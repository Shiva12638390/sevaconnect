import { useEffect, useState } from "react";

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function useLowPowerDevice(): boolean {
  const reducedMotion = usePrefersReducedMotion();
  const [lowPowerHardware] = useState<boolean>(() => {
    if (typeof navigator === "undefined") return false;
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const saveData = Boolean(nav.connection?.saveData);
    const lowCores = typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 1;
    const lowRam = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 1;
    return saveData || lowCores || lowRam;
  });

  return reducedMotion || lowPowerHardware;
}
