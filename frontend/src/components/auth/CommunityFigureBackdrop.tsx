import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createCommunityFigureSlot } from "../landing/webgl/CommunityFigureScene";
import { clampStageDpr, isMobileStageViewport } from "../landing/webgl/heroStageMath";
import { usePrefersReducedMotion } from "../landing/usePrefersReducedMotion";

/**
 * Full-bleed interactive three-volunteers-holding-a-heart particle backdrop for LoginPage.
 * Reuses the exact same GLSL shader, cursor hole repulsion, and wake ring as the landing page.
 */
export function CommunityFigureBackdrop() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || reducedMotion || typeof window === "undefined") return;

    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    let dpr = clampStageDpr(window.devicePixelRatio || 1, width);
    let isMobile = isMobileStageViewport(width);
    let disposed = false;
    let rafId = 0;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: "high-performance"
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x0b1416, 1);
    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    mount.appendChild(canvas);

    const slot = createCommunityFigureSlot(width, height, dpr, {
      sectionIds: ["login-stage"],
      priority: 1,
      centered: true,
      liftOnMobile: true
    });
    slot.onVisibilityChange?.(true);

    const pointer = { ndcX: 0, ndcY: 0, active: false };
    let lastInteractMs = -10000;

    const onPointerMove = (e: PointerEvent) => {
      pointer.ndcX = (e.clientX / Math.max(1, width)) * 2 - 1;
      pointer.ndcY = -((e.clientY / Math.max(1, height)) * 2 - 1);
      pointer.active = true;
      lastInteractMs = performance.now();
    };

    const onPointerDown = (e: PointerEvent) => {
      pointer.ndcX = (e.clientX / Math.max(1, width)) * 2 - 1;
      pointer.ndcY = -((e.clientY / Math.max(1, height)) * 2 - 1);
      pointer.active = true;
      lastInteractMs = performance.now();
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onResize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = clampStageDpr(window.devicePixelRatio || 1, width);
      isMobile = isMobileStageViewport(width);
      renderer?.setPixelRatio(dpr);
      renderer?.setSize(width, height, false);
      slot.resize?.(width, height, dpr);
    };

    let lastFrameMs = performance.now();
    const tick = (nowMs: number) => {
      if (disposed || !renderer) return;
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden) {
        lastFrameMs = nowMs;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
      lastFrameMs = nowMs;

      const stillActive = pointer.active && nowMs - lastInteractMs < 2400;
      slot.update({
        nowMs,
        dt,
        width,
        height,
        dpr,
        isMobile,
        pointerNdcX: pointer.ndcX,
        pointerNdcY: pointer.ndcY,
        pointerActive: stillActive,
        scrollY: window.scrollY,
        scrollVelocityPx: 0,
        storyProgress: 0,
        bloomPass: null,
        reportHeroStretch: () => undefined
      });
      renderer.render(slot.scene, slot.camera);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    window.addEventListener("resize", onResize, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("mouseleave", onPointerLeave);
      window.removeEventListener("resize", onResize);
      slot.dispose();
      renderer?.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, [reducedMotion]);

  return (
    <div
      aria-hidden="true"
      data-login-figure-backdrop="true"
      className="pointer-events-none fixed inset-0 z-0 bg-[#0B1416]"
      style={
        reducedMotion
          ? {
              backgroundImage:
                "radial-gradient(520px circle at 50% 32%, rgba(63, 191, 173, 0.16), transparent 65%), radial-gradient(360px circle at 50% 24%, rgba(242, 140, 40, 0.12), transparent 60%)"
            }
          : undefined
      }
    >
      <div ref={mountRef} className="h-full w-full" />
    </div>
  );
}
