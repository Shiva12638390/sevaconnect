import { useEffect, useRef, useState } from "react";
import { formatIndianNumber } from "../../lib/formatters";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

interface CounterProps {
  value: number;
  suffix?: string;
  decimals?: number;
  durationMs?: number;
  className?: string;
}

/**
 * Counts smoothly from 0 to target value once upon entering the viewport.
 * Immediately displays final formatted number when prefers-reduced-motion is enabled.
 */
export function Counter({
  value,
  suffix = "",
  decimals = 0,
  durationMs = 1100,
  className = ""
}: CounterProps) {
  const reducedMotion = usePrefersReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const [displayVal, setDisplayVal] = useState<number>(reducedMotion ? value : 0);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayVal(value);
      return;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setDisplayVal(value);
      return;
    }

    let rafId = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || hasAnimatedRef.current) return;
        hasAnimatedRef.current = true;
        observer.disconnect();

        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / durationMs);
          // cubic-bezier(0.22, 1, 0.36, 1)-like easeOut
          const eased = 1 - Math.pow(1 - t, 3);
          setDisplayVal(value * eased);
          if (t < 1) {
            rafId = window.requestAnimationFrame(tick);
          } else {
            setDisplayVal(value);
          }
        };
        rafId = window.requestAnimationFrame(tick);
      },
      { threshold: 0.25 }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, [value, durationMs, reducedMotion]);

  const formatted =
    decimals > 0
      ? displayVal.toFixed(decimals)
      : formatIndianNumber(Math.round(displayVal));

  return (
    <span ref={ref} className={className}>
      {formatted}
      {suffix}
    </span>
  );
}
