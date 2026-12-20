import { useEffect, useRef, useState, type RefObject } from "react";
import { gsap } from "../../lib/gsap";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

type CursorMode = "default" | "interactive" | "text" | "label";

/**
 * MochaAndMiso-inspired dual-layer lerp custom pointer follower with data-cursor action pills.
 * Desktop pointer devices only (`hover: hover` + `pointer: fine`); remains hidden until
 * first real pointer movement so it never sits orphaned at (0,0).
 */
export function KineticCursor() {
  const reducedMotion = usePrefersReducedMotion();
  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const [label, setLabel] = useState<string>("");
  const [mode, setMode] = useState<CursorMode>("default");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (reducedMotion || typeof window === "undefined") return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    let rafId = 0;
    let active = false;
    let isHidden = document.hidden;
    let currentMode: CursorMode = "default";
    let currentLabel = "";
    const pos = { tx: -120, ty: -120, dx: -120, dy: -120, rx: -120, ry: -120 };

    const commitCursorState = (nextMode: CursorMode, nextLabel: string) => {
      if (nextMode !== currentMode) {
        currentMode = nextMode;
        setMode(nextMode);
      }
      if (nextLabel !== currentLabel) {
        currentLabel = nextLabel;
        setLabel(nextLabel);
      }
    };

    const updateTargetState = (target: EventTarget | null) => {
      if (!(target instanceof Element)) {
        commitCursorState("default", "");
        return;
      }

      const labelled = target.closest<HTMLElement>("[data-cursor]");
      const interactive = target.closest<HTMLElement>(
        "a, button, [role='button'], summary, [data-magnetic]"
      );

      if (labelled?.dataset.cursor) {
        if (!interactive || interactive === labelled || interactive.contains(labelled)) {
          commitCursorState("label", labelled.dataset.cursor);
          return;
        }
      }

      if (interactive) {
        commitCursorState("interactive", "");
        return;
      }

      if (target.closest("h1, h2, h3, p, blockquote, [data-cursor-text]")) {
        commitCursorState("text", "");
        return;
      }

      commitCursorState("default", "");
    };

    const tick = () => {
      rafId = window.requestAnimationFrame(tick);
      if (isHidden || !active) return;

      pos.dx += (pos.tx - pos.dx) * 0.85;
      pos.dy += (pos.ty - pos.dy) * 0.85;
      pos.rx += (pos.tx - pos.rx) * 0.12;
      pos.ry += (pos.ty - pos.ry) * 0.12;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${pos.dx.toFixed(1)}px, ${pos.dy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${pos.rx.toFixed(1)}px, ${pos.ry.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pos.tx = e.clientX;
      pos.ty = e.clientY;
      if (!active) {
        pos.dx = pos.rx = e.clientX;
        pos.dy = pos.ry = e.clientY;
        active = true;
        setVisible(true);
      }
      updateTargetState(e.target);
    };

    const onPointerLeave = () => {
      active = false;
      setVisible(false);
    };

    const onVisibilityChange = () => {
      isHidden = document.hidden;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibilityChange);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[9990] hidden transition-opacity duration-200 md:block ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <div ref={dotRef} className="pointer-events-none fixed left-0 top-0">
        <span
          className={`block h-2 w-2 rounded-full transition-all duration-200 ease-out ${
            mode === "text"
              ? "scale-[5] bg-teal-600/15 opacity-100 ring-1 ring-teal-500/25 dark:bg-teal-300/15 dark:ring-teal-300/25"
              : mode === "interactive" || mode === "label"
                ? "scale-0 bg-ember-500 opacity-0"
                : "scale-100 bg-ember-500 opacity-100 shadow-[0_0_12px_rgba(249,115,22,0.78)] dark:bg-orange-400"
          }`}
        />
      </div>

      <div ref={ringRef} className="pointer-events-none fixed left-0 top-0">
        <span
          className={`flex items-center justify-center rounded-full border transition-all duration-200 ease-out ${
            mode === "label"
              ? "h-[68px] min-w-[68px] border-teal-400/75 bg-[#061417]/92 px-4 text-[10px] font-bold uppercase tracking-[0.18em] text-teal-100 shadow-lg backdrop-blur-md"
              : mode === "interactive"
                ? "h-[68px] w-[68px] border-ember-500/75 bg-ember-500/10 backdrop-blur-[1px] dark:border-orange-400/75 dark:bg-orange-400/12"
                : mode === "text"
                  ? "h-9 w-9 scale-75 border-teal-400/0 opacity-0"
                  : "h-9 w-9 scale-100 border-teal-700/50 bg-transparent dark:border-teal-400/50"
          }`}
        >
          {mode === "label" && label ? <span>{label}</span> : null}
        </span>
      </div>
    </div>
  );
}

/**
 * MochaAndMiso-inspired GSAP magnetic pull (`gsap.quickTo`) with elastic snapback
 * (`elastic.out(1.2, 0.5)`) across `[data-magnetic]` elements inside `containerRef`.
 */
export function useMagneticControls(
  containerRef: RefObject<HTMLElement | null>,
  enabled = true
): void {
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const root = containerRef.current;
    if (!enabled || reducedMotion || !root || typeof window === "undefined") return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const cleanups = new Map<HTMLElement, () => void>();

    const bindElement = (el: HTMLElement) => {
      if (cleanups.has(el)) return;

      const rawStrength = Number.parseFloat(el.dataset.magnetic || "");
      const strength =
        Number.isFinite(rawStrength) && rawStrength > 0 ? Math.min(rawStrength, 0.9) : 0.42;

      let xTo = gsap.quickTo(el, "x", { duration: 0.4, ease: "power3.out" });
      let yTo = gsap.quickTo(el, "y", { duration: 0.4, ease: "power3.out" });
      let snapTween: gsap.core.Tween | null = null;
      let needsQuickToRefresh = false;

      const ensureQuickToReady = () => {
        if (snapTween) {
          snapTween.kill();
          snapTween = null;
          needsQuickToRefresh = true;
        }
        if (needsQuickToRefresh) {
          xTo.tween.kill();
          yTo.tween.kill();
          xTo = gsap.quickTo(el, "x", { duration: 0.4, ease: "power3.out" });
          yTo = gsap.quickTo(el, "y", { duration: 0.4, ease: "power3.out" });
          needsQuickToRefresh = false;
        }
      };

      const onPointerEnter = () => {
        ensureQuickToReady();
      };

      const onPointerMove = (e: PointerEvent) => {
        ensureQuickToReady();

        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const maxDist = Math.max(rect.width, rect.height, 80) * 1.1;
        const dist = Math.hypot(dx, dy);
        const falloff = Math.max(0.2, 1 - dist / maxDist);

        const targetX = Math.max(-24, Math.min(24, dx * strength * (0.65 + falloff * 0.35)));
        const targetY = Math.max(-16, Math.min(16, dy * strength * (0.65 + falloff * 0.35)));

        xTo(targetX);
        yTo(targetY);
      };

      const onPointerLeave = () => {
        xTo.tween.pause();
        yTo.tween.pause();
        needsQuickToRefresh = true;
        snapTween?.kill();
        snapTween = gsap.to(el, {
          x: 0,
          y: 0,
          duration: 0.72,
          ease: "elastic.out(1.2, 0.5)",
          overwrite: false,
          onComplete: () => {
            snapTween = null;
          }
        });
      };

      el.addEventListener("pointerenter", onPointerEnter, { passive: true });
      el.addEventListener("pointermove", onPointerMove, { passive: true });
      el.addEventListener("pointerleave", onPointerLeave, { passive: true });

      cleanups.set(el, () => {
        el.removeEventListener("pointerenter", onPointerEnter);
        el.removeEventListener("pointermove", onPointerMove);
        el.removeEventListener("pointerleave", onPointerLeave);
        snapTween?.kill();
        snapTween = null;
        xTo.tween.kill();
        yTo.tween.kill();
        gsap.set(el, { clearProps: "x,y,transform" });
      });
    };

    const syncAll = () => {
      const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-magnetic]"));
      const activeSet = new Set(nodes);

      for (const [el, dispose] of cleanups.entries()) {
        if (!activeSet.has(el)) {
          dispose();
          cleanups.delete(el);
        }
      }
      for (const node of nodes) {
        bindElement(node);
      }
    };

    syncAll();

    const observer =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => syncAll())
        : null;
    observer?.observe(root, { childList: true, subtree: true });

    return () => {
      observer?.disconnect();
      for (const dispose of cleanups.values()) {
        dispose();
      }
      cleanups.clear();
    };
  }, [containerRef, enabled, reducedMotion]);
}
