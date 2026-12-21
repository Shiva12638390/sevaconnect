import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

type HoverKind = "default" | "interactive" | "label";

/**
 * Desktop-only custom cursor: crisp teal core dot paired with a 0.15-lerp trailing ring
 * that grows on buttons/links, reveals short action labels ("Apply", "Explore", "View"),
 * and shrinks on pointer press. Disabled cleanly on touch devices and prefers-reduced-motion.
 */
export function CustomCursor() {
  const reducedMotion = usePrefersReducedMotion();
  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [hoverKind, setHoverKind] = useState<HoverKind>("default");
  const [label, setLabel] = useState("");

  useEffect(() => {
    if (reducedMotion || typeof window === "undefined") return;
    const finePointer =
      window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches ||
      window.matchMedia("(hover: hover)").matches;
    if (!finePointer) return;

    document.documentElement.classList.add("seva-custom-cursor-active");

    let rafId = 0;
    let seenPointer = false;
    const pos = { tx: -120, ty: -120, dx: -120, dy: -120, rx: -120, ry: -120 };

    const resolveTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) {
        setHoverKind("default");
        setLabel("");
        return;
      }

      const customTarget = target.closest<HTMLElement>("[data-cursor]");
      if (customTarget?.dataset.cursor) {
        setHoverKind("label");
        setLabel(customTarget.dataset.cursor);
        return;
      }

      if (target.closest("a, button, [role='button']")) {
        setHoverKind("interactive");
        setLabel("");
        return;
      }

      setHoverKind("default");
      setLabel("");
    };

    const tick = () => {
      pos.dx += (pos.tx - pos.dx) * 0.72;
      pos.dy += (pos.ty - pos.dy) * 0.72;
      pos.rx += (pos.tx - pos.rx) * 0.15;
      pos.ry += (pos.ty - pos.ry) * 0.15;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${pos.dx.toFixed(1)}px, ${pos.dy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${pos.rx.toFixed(1)}px, ${pos.ry.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pos.tx = e.clientX;
      pos.ty = e.clientY;
      if (!seenPointer) {
        pos.dx = pos.rx = e.clientX;
        pos.dy = pos.ry = e.clientY;
        seenPointer = true;
        setVisible(true);
      }
      resolveTarget(e.target);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") setPressed(true);
    };

    const onPointerUp = () => setPressed(false);
    const onTouchStart = () => {
      setVisible(false);
      document.documentElement.classList.remove("seva-custom-cursor-active");
    };
    const onLeave = () => {
      seenPointer = false;
      setVisible(false);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true, once: true });
    document.addEventListener("mouseleave", onLeave);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.documentElement.classList.remove("seva-custom-cursor-active");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[9995] hidden transition-opacity duration-200 md:block ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <div
        ref={dotRef}
        className={`fixed left-0 top-0 rounded-full transition-[width,height,opacity,background-color] duration-200 ${
          hoverKind === "label"
            ? "h-1.5 w-1.5 scale-0 opacity-0"
            : hoverKind === "interactive"
              ? "h-2 w-2 bg-[#F28C28]"
              : "h-2 w-2 bg-[#3FBFAD] shadow-[0_0_10px_rgba(63,191,173,0.85)]"
        }`}
      />
      <div
        ref={ringRef}
        className={`fixed left-0 top-0 flex items-center justify-center rounded-full border transition-[width,height,background-color,border-color,transform] duration-200 ${
          pressed ? "scale-[0.8]" : "scale-100"
        } ${
          hoverKind === "label"
            ? "h-12 min-w-[74px] border-[#3FBFAD] bg-[#0B0F10]/90 px-3.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#F5F7F7] shadow-[0_0_24px_rgba(63,191,173,0.35)] backdrop-blur-md"
            : hoverKind === "interactive"
              ? "h-14 w-14 border-[#F28C28]/80 bg-[#F28C28]/10"
              : "h-9 w-9 border-[#3FBFAD]/60 bg-transparent"
        }`}
      >
        {hoverKind === "label" && label ? <span>{label}</span> : null}
      </div>
    </div>
  );
}
