import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { useLenis } from "../../../lib/lenis";
import { usePrefersReducedMotion } from "../usePrefersReducedMotion";
import {
  HERO_BLOOM_BASE,
  LANDING_STAGE_SECTION_IDS,
  STAGE_BG_HEX,
  clampStageDpr,
  isMobileStageViewport,
  type LandingStageSlotId,
  type StageFrameContext,
  type WebGLStageRegistry,
  type WebGLStageSlot,
  type WebGLStageSlotFactory
} from "./heroStageMath";
import { createHeroStageSlot } from "./HeroStageScene";
import {
  WebGLStageContext,
  WebGLStageProvider,
  useRegisterWebGLStageSlot,
  useWebGLStageRegistry
} from "./WebGLStageContext";

export type {
  LandingStageSlotId,
  StageFrameContext,
  WebGLStageRegistry,
  WebGLStageSlot,
  WebGLStageSlotFactory
};
export {
  LANDING_STAGE_SECTION_IDS,
  WebGLStageProvider,
  useRegisterWebGLStageSlot,
  useWebGLStageRegistry
};

type StageStatus = "loading" | "active" | "reduced-motion" | "fallback";

export interface SharedWebGLStageProps {
  /** Normalized scroll story index shared across landing sections */
  storyProgressRef?: React.MutableRefObject<number>;
  /** Additional scene slot factories (extensible entry point for Phases 3 and 4) */
  slotFactories?: WebGLStageSlotFactory[];
  /** Imperative callback exposing slot registration hooks once stage initializes */
  onRegistryReady?: (registry: WebGLStageRegistry) => void;
}

/**
 * Single shared WebGL <canvas> stage for LandingPage:
 * - Renders static #0B0F10 dark background while loading or under prefers-reduced-motion: reduce.
 * - Clamps DPR at min(devicePixelRatio || 1, 2) on desktop and 1.5 on mobile (< 768px).
 * - Pauses rAF automatically when document.hidden is true.
 * - Tracks visible sections (#hero, #who-we-are / #volunteers-section, #impact-showcase)
 *   so off-screen effects pause cleanly.
 * - Uses EffectComposer + RenderPass + UnrealBloomPass + OutputPass on desktop (>= 768px)
 *   only when Hero bloom is active; disables bloom and renders directly on mobile (< 768px).
 */
export function SharedWebGLStage({
  storyProgressRef,
  slotFactories,
  onRegistryReady
}: SharedWebGLStageProps) {
  const reducedMotion = usePrefersReducedMotion();
  const stageCtx = useContext(WebGLStageContext);
  const lenis = useLenis();
  const lenisRef = useRef(lenis);
  lenisRef.current = lenis;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const onRegistryReadyRef = useRef(onRegistryReady);
  onRegistryReadyRef.current = onRegistryReady;

  const [stageStatus, setStageStatus] = useState<StageStatus>(() =>
    reducedMotion ? "reduced-motion" : "loading"
  );

  const reportHeroStretch = useCallback((scaleX: number) => {
    const host = hostRef.current;
    if (!host) return;
    const formatted = scaleX.toFixed(3);
    if (host.getAttribute("data-hero-stretch") !== formatted) {
      host.setAttribute("data-hero-stretch", formatted);
    }
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setStageStatus("reduced-motion");
      reportHeroStretch(1);
      return;
    }

    const hostEl = hostRef.current;
    const mountEl = canvasMountRef.current;
    if (!hostEl || !mountEl || typeof window === "undefined") return;

    let cancelled = false;
    let rafId = 0;
    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    let dpr = clampStageDpr(window.devicePixelRatio || 1, width);
    let isMobile = isMobileStageViewport(width);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isMobile,
        powerPreference: "high-performance"
      });
    } catch {
      setStageStatus("fallback");
      return;
    }

    if (cancelled) {
      renderer.dispose();
      return;
    }

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(STAGE_BG_HEX, 1);

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.setAttribute("aria-hidden", "true");
    canvas.setAttribute("data-testid", "shared-webgl-canvas");
    mountEl.appendChild(canvas);

    // Desktop-only post-processing pipeline (created lazily only when desktop Hero bloom runs)
    let composer: EffectComposer | null = null;
    let renderPass: RenderPass | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let outputPass: OutputPass | null = null;

    const disposeComposer = () => {
      if (renderPass) {
        renderPass.dispose();
        renderPass = null;
      }
      if (bloomPass) {
        bloomPass.dispose();
        bloomPass = null;
      }
      if (outputPass) {
        outputPass.dispose();
        outputPass = null;
      }
      if (composer) {
        composer.dispose();
        composer = null;
      }
    };

    const ensureHeroComposer = (heroSlot: WebGLStageSlot) => {
      if (!renderer || isMobile) return null;
      if (!composer) {
        const halfW = Math.max(1, Math.floor(width / 2));
        const halfH = Math.max(1, Math.floor(height / 2));
        renderPass = new RenderPass(
          heroSlot.scene,
          heroSlot.camera,
          null,
          new THREE.Color(STAGE_BG_HEX),
          1.0
        );
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(halfW, halfH),
          HERO_BLOOM_BASE.strength,
          HERO_BLOOM_BASE.radius,
          HERO_BLOOM_BASE.threshold
        );
        outputPass = new OutputPass();

        composer = new EffectComposer(renderer);
        composer.setPixelRatio(dpr);
        composer.setSize(width, height);
        composer.addPass(renderPass);
        composer.addPass(bloomPass);
        composer.addPass(outputPass);
        // Keep bloom targets at half-resolution after EffectComposer.addPass calls setSize
        bloomPass.setSize(halfW, halfH);
      } else if (renderPass) {
        renderPass.scene = heroSlot.scene;
        renderPass.camera = heroSlot.camera;
      }
      if (bloomPass) {
        bloomPass.enabled = true;
      }
      return composer;
    };

    // Multi-scene slot registry with dominant-ratio switching so scenes never bleed together
    const slots = new Map<LandingStageSlotId, WebGLStageSlot>();
    const sectionRatios = new Map<string, number>();
    const slotParticleCounts = new WeakMap<WebGLStageSlot, number>();
    const slotTileCounts = new WeakMap<WebGLStageSlot, number>();
    const slotVisibleNotified = new Map<LandingStageSlotId, boolean>();
    const observedElements = new Map<string, Element>();
    let sectionObserver: IntersectionObserver | null = null;
    let domMutationObserver: MutationObserver | null = null;
    let activePrimarySlotId: LandingStageSlotId | null = null;
    let lastRatioScrollY = -1;
    let needsRatioRefresh = true;
    let hadVisibleFrame = false;

    const getSlotParticleCount = (slot: WebGLStageSlot): number => {
      const cached = slotParticleCounts.get(slot);
      if (cached !== undefined) return cached;
      let count = 0;
      slot.scene.traverse((obj) => {
        if (obj instanceof THREE.Points) {
          const posAttr = obj.geometry.getAttribute("position");
          if (posAttr) count += posAttr.count;
        }
      });
      slotParticleCounts.set(slot, count);
      return count;
    };

    const getSlotTileCount = (slot: WebGLStageSlot): number => {
      const cached = slotTileCounts.get(slot);
      if (cached !== undefined) return cached;
      let count = 0;
      slot.scene.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) {
          count += obj.count;
        }
      });
      slotTileCounts.set(slot, count);
      return count;
    };

    const getSlotRatio = (slot: WebGLStageSlot): number => {
      let best = 0;
      for (const id of slot.sectionIds) {
        const r = sectionRatios.get(id) ?? 0;
        if (r > best) best = r;
      }
      return best;
    };

    const pickPrimarySlot = (): WebGLStageSlot | null => {
      let bestSlot: WebGLStageSlot | null = null;
      let bestRatio = 0;

      slots.forEach((slot) => {
        const ratio = getSlotRatio(slot);
        if (ratio <= 0.01) return;

        if (!bestSlot) {
          bestSlot = slot;
          bestRatio = ratio;
          return;
        }

        const isCandidateHero = slot.id === "hero";
        const isBestHero = bestSlot.id === "hero";

        // When a non-hero section reaches or exceeds Hero's visible ratio, switch cleanly to it
        if (isBestHero && !isCandidateHero && ratio >= bestRatio - 0.005) {
          bestSlot = slot;
          bestRatio = ratio;
          return;
        }
        if (!isBestHero && isCandidateHero && ratio > bestRatio + 0.005) {
          bestSlot = slot;
          bestRatio = ratio;
          return;
        }
        if (ratio > bestRatio + 0.005) {
          bestSlot = slot;
          bestRatio = ratio;
          return;
        }
        if (Math.abs(ratio - bestRatio) <= 0.005 && (slot.priority ?? 0) > (bestSlot.priority ?? 0)) {
          bestSlot = slot;
          bestRatio = ratio;
        }
      });

      return bestSlot;
    };

    const syncPrimarySlotState = (primary: WebGLStageSlot | null) => {
      const nextId = primary ? primary.id : null;
      activePrimarySlotId = nextId;

      slots.forEach((slot) => {
        const isVisible = slot.id === nextId;
        if (slotVisibleNotified.get(slot.id) !== isVisible) {
          slotVisibleNotified.set(slot.id, isVisible);
          slot.onVisibilityChange?.(isVisible);
        }
      });

      const nextActiveAttr = primary ? primary.id : "";
      if (hostEl.getAttribute("data-active-slots") !== nextActiveAttr) {
        hostEl.setAttribute("data-active-slots", nextActiveAttr);
      }

      const nextParticleAttr = primary ? String(getSlotParticleCount(primary)) : "0";
      if (hostEl.getAttribute("data-particle-count") !== nextParticleAttr) {
        hostEl.setAttribute("data-particle-count", nextParticleAttr);
      }

      const nextTileAttr = primary ? String(getSlotTileCount(primary)) : "0";
      if (hostEl.getAttribute("data-tile-count") !== nextTileAttr) {
        hostEl.setAttribute("data-tile-count", nextTileAttr);
      }

      const nextBackdrop = nextId === "photo-dissolve" ? "#F4F6F6" : "";
      if (hostEl.style.backgroundColor !== nextBackdrop) {
        hostEl.style.backgroundColor = nextBackdrop;
      }

      if (nextId !== "hero") {
        reportHeroStretch(1);
      }
    };

    const computeDomSectionRatios = () => {
      const vh = Math.max(1, height);
      observedElements.forEach((el, id) => {
        const rect = el.getBoundingClientRect();
        const visiblePx = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
        const denom = Math.max(1, Math.min(rect.height, vh));
        const ratio = visiblePx > 0 ? Math.min(1, visiblePx / denom) : 0;
        if (ratio > 0) {
          sectionRatios.set(id, ratio);
        } else {
          sectionRatios.delete(id);
        }
      });
      needsRatioRefresh = false;
      lastRatioScrollY = window.scrollY;
      syncPrimarySlotState(pickPrimarySlot());
    };

    const refreshObservedSections = () => {
      if (typeof IntersectionObserver === "undefined") {
        sectionRatios.set("hero", 1);
        syncPrimarySlotState(pickPrimarySlot());
        return;
      }

      const targetIds = new Set<string>(LANDING_STAGE_SECTION_IDS);
      slots.forEach((slot) => {
        slot.sectionIds.forEach((id) => targetIds.add(id));
      });

      if (!sectionObserver) {
        sectionObserver = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const id = entry.target.id;
              if (!id) continue;
              if (entry.isIntersecting) {
                sectionRatios.set(id, entry.intersectionRatio);
              } else {
                sectionRatios.delete(id);
              }
            }
            needsRatioRefresh = true;
            computeDomSectionRatios();
          },
          { threshold: [0, 0.05, 0.15, 0.25, 0.4, 0.5, 0.65, 0.8, 1] }
        );
      }

      targetIds.forEach((id) => {
        const el = document.getElementById(id);
        const existing = observedElements.get(id);
        if (el && el !== existing) {
          if (existing) sectionObserver?.unobserve(existing);
          observedElements.set(id, el);
          sectionObserver?.observe(el);
        } else if (!el && existing) {
          sectionObserver?.unobserve(existing);
          observedElements.delete(id);
          sectionRatios.delete(id);
        }
      });

      computeDomSectionRatios();
    };

    const registerSlot = (slot: WebGLStageSlot): (() => void) => {
      const existing = slots.get(slot.id);
      if (existing && existing !== slot) {
        if (activePrimarySlotId === slot.id) activePrimarySlotId = null;
        existing.dispose();
      }
      slots.set(slot.id, slot);
      slot.resize?.(width, height, dpr);
      slotVisibleNotified.set(slot.id, false);
      slot.onVisibilityChange?.(false);
      refreshObservedSections();

      return () => {
        if (slots.get(slot.id) === slot) {
          if (activePrimarySlotId === slot.id) activePrimarySlotId = null;
          slotVisibleNotified.delete(slot.id);
          slots.delete(slot.id);
          slot.dispose();
          syncPrimarySlotState(pickPrimarySlot());
        }
      };
    };

    const registry: WebGLStageRegistry = {
      registerSlot,
      getVisibleSectionIds: () => Array.from(sectionRatios.keys()),
      isSlotVisible: (id) => {
        const slot = slots.get(id);
        return slot ? getSlotRatio(slot) > 0.01 : false;
      }
    };

    // Register Phase 2 Hero slot and any declarative / context-provided extra slots (Phases 3-4)
    const unregisterFns: Array<() => void> = [];
    unregisterFns.push(registerSlot(createHeroStageSlot(width, height)));
    if (slotFactories && slotFactories.length > 0) {
      for (const factory of slotFactories) {
        unregisterFns.push(registerSlot(factory(width, height, dpr)));
      }
    }
    if (stageCtx) {
      unregisterFns.push(
        stageCtx.attachLiveStage(
          (factory) => registerSlot(factory(width, height, dpr)),
          registry
        )
      );
    }

    refreshObservedSections();
    onRegistryReadyRef.current?.(registry);

    if (typeof MutationObserver !== "undefined") {
      domMutationObserver = new MutationObserver(() => {
        refreshObservedSections();
      });
      domMutationObserver.observe(document.body, { childList: true, subtree: true });
    }

    // Shared pointer + scroll velocity inputs
    const pointer = { ndcX: 0, ndcY: 0, active: false };
    let lastScrollY = window.scrollY;
    let wheelImpulsePx = 0;

    const onPointerMove = (e: PointerEvent) => {
      // Unified Pointer Events: mouse, pen, and touch all drive the shared stage
      pointer.ndcX = (e.clientX / Math.max(1, width)) * 2 - 1;
      pointer.ndcY = -((e.clientY / Math.max(1, height)) * 2 - 1);
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onWheel = (e: WheelEvent) => {
      const mag = Math.abs(e.deltaY);
      if (mag > 0) {
        wheelImpulsePx = Math.min(3200, wheelImpulsePx + mag * 7.5);
      }
    };

    const onResize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = clampStageDpr(window.devicePixelRatio || 1, width);
      isMobile = isMobileStageViewport(width);

      if (renderer) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
      }

      if (isMobile) {
        // Disable bloom cleanly on mobile (< 768px) and release bloom targets
        if (bloomPass) {
          bloomPass.enabled = false;
        }
        disposeComposer();
      } else if (composer) {
        composer.setPixelRatio(dpr);
        composer.setSize(width, height);
        if (bloomPass) {
          bloomPass.setSize(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
        }
      }

      slots.forEach((slot) => {
        slot.resize?.(width, height, dpr);
      });
      refreshObservedSections();
    };

    let lastFrameTime = performance.now();

    const tick = (nowMs: number) => {
      if (cancelled) return;
      if (document.hidden) {
        rafId = 0;
        return;
      }

      rafId = window.requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameTime) * 0.001));
      lastFrameTime = nowMs;

      // Combine Lenis smooth velocity, native scrollY velocity, and direct wheel impulse
      const currentScrollY = window.scrollY;
      const nativeSpeedPx = Math.abs(currentScrollY - lastScrollY) / Math.max(0.008, dt);
      lastScrollY = currentScrollY;

      const lenisVel = Math.abs(lenisRef.current?.velocity ?? 0);
      const lenisSpeedPx = lenisVel / Math.max(0.008, dt);

      wheelImpulsePx *= Math.exp(-9.5 * dt);
      if (wheelImpulsePx < 8) wheelImpulsePx = 0;

      const scrollVelocityPx = Math.max(lenisSpeedPx, nativeSpeedPx, wheelImpulsePx);

      if (needsRatioRefresh || currentScrollY !== lastRatioScrollY) {
        computeDomSectionRatios();
      }

      const primarySlot = pickPrimarySlot();
      syncPrimarySlotState(primarySlot);

      if (!primarySlot) {
        if (hadVisibleFrame && renderer) {
          renderer.setClearColor(0x000000, 0);
          renderer.clear(true, true, true);
          hadVisibleFrame = false;
        }
        return;
      }

      hadVisibleFrame = true;

      const useDesktopHeroBloom = Boolean(
        primarySlot.id === "hero" && primarySlot.usesBloom && !isMobile
      );

      const frameCtx: StageFrameContext = {
        nowMs,
        dt,
        width,
        height,
        dpr,
        isMobile,
        pointerNdcX: pointer.ndcX,
        pointerNdcY: pointer.ndcY,
        pointerActive: pointer.active,
        scrollY: currentScrollY,
        scrollVelocityPx,
        storyProgress: storyProgressRef?.current ?? 0,
        bloomPass: useDesktopHeroBloom ? bloomPass : null,
        reportHeroStretch
      };

      if (useDesktopHeroBloom) {
        const activeComposer = ensureHeroComposer(primarySlot);
        frameCtx.bloomPass = bloomPass;
        primarySlot.update(frameCtx);

        if (activeComposer) {
          activeComposer.render();
          return;
        }
      }

      if (!renderer) return;
      if (bloomPass) {
        bloomPass.enabled = false;
      }

      // Direct renderer.render() path on mobile (< 768px) and non-bloom slots (community-figure, photo-dissolve*)
      primarySlot.update(frameCtx);
      renderer.setClearColor(primarySlot.id.startsWith("photo-dissolve") ? 0xf4f6f6 : STAGE_BG_HEX, 1);
      renderer.render(primarySlot.scene, primarySlot.camera);
    };

    const scheduleTick = () => {
      if (cancelled || document.hidden || rafId !== 0) return;
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        scheduleTick();
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", onPointerLeave);
    document.addEventListener("mouseleave", onPointerLeave);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    hostEl.setAttribute("data-webgl-stage", "active");
    setStageStatus("active");
    reportHeroStretch(1);
    scheduleTick();

    return () => {
      cancelled = true;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onPointerLeave);
      document.removeEventListener("mouseleave", onPointerLeave);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      domMutationObserver?.disconnect();
      sectionObserver?.disconnect();

      unregisterFns.forEach((fn) => fn());
      slots.forEach((slot) => slot.dispose());
      slots.clear();
      disposeComposer();

      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement);
        }
      }
    };
  }, [reducedMotion, reportHeroStretch, slotFactories, stageCtx, storyProgressRef]);

  const showStaticDarkHero = stageStatus !== "active";

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-shared-canvas="true"
      data-webgl-stage={stageStatus}
      data-hero-stretch="1.000"
      data-active-slots=""
      data-particle-count="0"
      data-tile-count="0"
      className={`pointer-events-none fixed inset-0 z-[2] ${
        showStaticDarkHero ? "bg-[#0B0F10]" : "bg-transparent"
      }`}
      style={
        showStaticDarkHero
          ? {
              backgroundImage:
                "radial-gradient(640px circle at 50% 24%, rgba(63, 191, 173, 0.08), transparent 65%), radial-gradient(480px circle at 76% 45%, rgba(242, 140, 40, 0.06), transparent 65%)"
            }
          : undefined
      }
    >
      <div ref={canvasMountRef} className="h-full w-full" />
    </div>
  );
}

export default SharedWebGLStage;
