import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

interface TextPressureHeadingProps {
  text: string;
  as?: "h1" | "h2" | "h3" | "span" | "div";
  className?: string;
  charClassName?: string;
  minWeight?: number;
  maxWeight?: number;
  minWidth?: number;
  maxWidth?: number;
  restWeight?: number;
  restWidth?: number;
  radius?: number;
  getCharClassName?: (char: string, index: number) => string;
}

/**
 * Sencruzo-inspired variable-font pressure headline (`SevaPressureFlex` / Roboto Flex wght + wdth).
 * Swells letter weight (250..900) and width (65..150) smoothly around the pointer when hovering
 * near Hero or Footer wordmarks while preserving crisp legibility at rest and on mobile.
 */
export function TextPressureHeading({
  text,
  as = "span",
  className = "",
  charClassName = "",
  minWeight = 250,
  maxWeight = 900,
  minWidth = 65,
  maxWidth = 150,
  restWeight = 520,
  restWidth = 102,
  radius = 270,
  getCharClassName
}: TextPressureHeadingProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const charRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const container = containerRef.current;
    if (!container || reducedMotion) return;
    if (
      typeof window === "undefined" ||
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches
    ) {
      return;
    }

    const targets = Array.from(text).map(() => ({
      w: restWeight,
      d: restWidth,
      tw: restWeight,
      td: restWidth
    }));
    let rafId = 0;
    let animating = false;
    let engaged = false;

    const applyVariations = () => {
      let dirty = false;
      for (let i = 0; i < charRefs.current.length; i++) {
        const span = charRefs.current[i];
        const st = targets[i];
        if (!span || !st) continue;
        const dw = st.tw - st.w;
        const dd = st.td - st.d;
        if (Math.abs(dw) > 0.45 || Math.abs(dd) > 0.2) {
          st.w += dw * 0.24;
          st.d += dd * 0.24;
          span.style.fontVariationSettings = `'wght' ${Math.round(st.w)}, 'wdth' ${Math.round(st.d)}, 'opsz' 120`;
          dirty = true;
        }
      }
      if (dirty) {
        rafId = window.requestAnimationFrame(applyVariations);
      } else {
        animating = false;
      }
    };

    const kick = () => {
      if (!animating) {
        animating = true;
        rafId = window.requestAnimationFrame(applyVariations);
      }
    };

    const resetToRest = () => {
      if (!engaged) return;
      engaged = false;
      for (let i = 0; i < targets.length; i++) {
        targets[i].tw = restWeight;
        targets[i].td = restWidth;
      }
      kick();
    };

    const onPointerMove = (e: PointerEvent) => {
      const box = container.getBoundingClientRect();
      const padX = Math.max(120, radius * 0.5);
      const padY = Math.max(96, radius * 0.45);
      const withinZone =
        e.clientX >= box.left - padX &&
        e.clientX <= box.right + padX &&
        e.clientY >= box.top - padY &&
        e.clientY <= box.bottom + padY;

      if (!withinZone) {
        resetToRest();
        return;
      }

      engaged = true;
      for (let i = 0; i < charRefs.current.length; i++) {
        const span = charRefs.current[i];
        const st = targets[i];
        if (!span || !st) continue;
        const rect = span.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const dist = Math.hypot(e.clientX - cx, (e.clientY - cy) * 0.72);
        const factor = Math.max(0, 1 - dist / radius);
        const smooth = factor * factor * (3 - 2 * factor);
        st.tw = minWeight + (maxWeight - minWeight) * smooth;
        st.td = minWidth + (maxWidth - minWidth) * smooth;
      }
      kick();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", resetToRest);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", resetToRest);
    };
  }, [maxWeight, maxWidth, minWeight, minWidth, radius, reducedMotion, restWeight, restWidth, text]);

  const Tag = as;
  const hasSpaces = text.includes(" ");
  const initialWeight = reducedMotion ? Math.max(640, restWeight) : restWeight;
  const initialWidth = reducedMotion ? Math.max(106, restWidth) : restWidth;

  return (
    <Tag
      ref={containerRef as never}
      aria-label={text}
      className={`font-pressure select-none leading-[0.95] ${className}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex items-baseline ${
          hasSpaces ? "flex-wrap" : "flex-nowrap whitespace-nowrap"
        }`}
      >
        {Array.from(text).map((ch, idx) => (
          <span
            key={`${ch}-${idx}`}
            ref={(el) => {
              charRefs.current[idx] = el;
            }}
            style={{
              fontVariationSettings: `'wght' ${initialWeight}, 'wdth' ${initialWidth}, 'opsz' 120`,
              willChange: "font-variation-settings"
            }}
            className={`inline-block transition-colors duration-200 ${ch === " " ? "w-[0.28em]" : ""} ${getCharClassName ? getCharClassName(ch, idx) : ""} ${charClassName}`}
          >
            {ch === " " ? "\u00A0" : ch}
          </span>
        ))}
      </span>
    </Tag>
  );
}
