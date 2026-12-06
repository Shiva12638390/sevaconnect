import { useEffect, useRef, useState } from "react";
import { useLowPowerDevice, usePrefersReducedMotion } from "./usePrefersReducedMotion";
import type { VantaEffectInstance } from "vanta/dist/vanta.dots.min";

function resolveCallable(mod: unknown): ((opts: Record<string, unknown>) => VantaEffectInstance) | null {
  if (typeof mod === "function") {
    return mod as (opts: Record<string, unknown>) => VantaEffectInstance;
  }
  if (mod && typeof mod === "object" && "default" in mod) {
    return resolveCallable((mod as { default?: unknown }).default);
  }
  return null;
}

export default function VantaDotsBg() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const effectRef = useRef<VantaEffectInstance | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const lowPower = useLowPowerDevice();
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || reducedMotion || lowPower) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "280px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reducedMotion, lowPower]);

  useEffect(() => {
    if (!inView || reducedMotion || lowPower || !containerRef.current) return;

    let cancelled = false;

    const initVanta = async () => {
      try {
        const threeModule = await import("three");
        const THREE = (threeModule as { default?: unknown }).default ?? threeModule;
        (window as Window & { THREE?: unknown }).THREE = THREE;

        const vantaModule = await import("vanta/dist/vanta.dots.min");
        const DOTS = resolveCallable(vantaModule);

        if (cancelled || !containerRef.current || !DOTS) return;

        effectRef.current?.destroy();
        effectRef.current = DOTS({
          el: containerRef.current,
          THREE,
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          scale: 1,
          scaleMobile: 1,
          color: 0x14b8a6,           // Glowing Teal particles
          color2: 0xf97316,          // Vibrant Orange secondary highlights
          backgroundColor: 0x071115, // Deep dark slate-teal backdrop
          size: 3.2,
          spacing: 30,
          showLines: true
        });
      } catch (err) {
        if (import.meta.env.DEV) {
          console.warn("[VantaDotsBg] Using static dot backdrop:", err);
        }
      }
    };

    initVanta();

    return () => {
      cancelled = true;
      effectRef.current?.destroy();
      effectRef.current = null;
    };
  }, [inView, reducedMotion, lowPower]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden bg-[#071115]"
      style={{
        backgroundImage:
          "radial-gradient(circle at 20% 20%, rgba(20,184,166,0.18), transparent 45%), radial-gradient(circle at 80% 75%, rgba(249,115,22,0.16), transparent 45%), radial-gradient(rgba(45,212,191,0.22) 1px, transparent 1px)",
        backgroundSize: "100% 100%, 100% 100%, 26px 26px"
      }}
    />
  );
}
