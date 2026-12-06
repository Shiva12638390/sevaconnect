import { useEffect, useRef } from "react";
import { useTheme } from "../../contexts/ThemeContext";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";
import type { VantaEffectInstance } from "vanta/dist/vanta.fog.min";

function resolveCallable(mod: unknown): ((opts: Record<string, unknown>) => VantaEffectInstance) | null {
  if (typeof mod === "function") {
    return mod as (opts: Record<string, unknown>) => VantaEffectInstance;
  }
  if (mod && typeof mod === "object" && "default" in mod) {
    return resolveCallable((mod as { default?: unknown }).default);
  }
  return null;
}

export default function VantaHeroBg() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const effectRef = useRef<VantaEffectInstance | null>(null);
  const { theme } = useTheme();
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion || !containerRef.current) return;

    let cancelled = false;

    const initVanta = async () => {
      try {
        const threeModule = await import("three");
        const THREE = (threeModule as { default?: unknown }).default ?? threeModule;
        (window as Window & { THREE?: unknown }).THREE = THREE;

        const vantaModule = await import("vanta/dist/vanta.fog.min");
        const FOG = resolveCallable(vantaModule);

        if (cancelled || !containerRef.current || !FOG) return;

        effectRef.current?.destroy();
        effectRef.current = FOG({
          el: containerRef.current,
          THREE,
          mouseControls: true,
          touchControls: true,
          gyroControls: false,
          minHeight: 200,
          minWidth: 200,
          highlightColor: theme === "dark" ? 0x2d6a4f : 0xfaf7f2,
          midtoneColor: theme === "dark" ? 0x1b4332 : 0xcaceab,
          lowlightColor: theme === "dark" ? 0x112a20 : 0x5c6e56,
          baseColor: theme === "dark" ? 0x0b1611 : 0xf7f2ec,
          blurFactor: 0.65,
          speed: 1.0,
          zoom: 0.85
        });
      } catch (err) {
        if (import.meta.env.DEV) {
          console.warn("[VantaHeroBg] WebGL initialization skipped:", err);
        }
      }
    };

    initVanta();

    return () => {
      cancelled = true;
      effectRef.current?.destroy();
      effectRef.current = null;
    };
  }, [theme, reducedMotion]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-95 transition-opacity duration-700"
    />
  );
}
