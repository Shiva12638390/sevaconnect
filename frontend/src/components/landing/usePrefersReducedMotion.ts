import { useEffect, useState } from "react";

const STORAGE_KEY = "sevaconnect_motion";
const MOTION_EVENT = "sevaconnect:motion-change";

export type MotionOverride = "auto" | "on" | "off";

export function readMotionOverride(): MotionOverride {
  if (typeof window === "undefined") return "auto";
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === "on" || val === "off") return val;
  } catch {
    // Ignore storage access errors in private browsing modes
  }
  return "auto";
}

export function setMotionOverride(next: MotionOverride): void {
  if (typeof window === "undefined") return;
  try {
    if (next === "auto") window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(MOTION_EVENT, { detail: next }));
}

function getSystemReduced(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function toggleMotionPreference(): boolean {
  const currentReduced = computeReduced(readMotionOverride(), getSystemReduced());
  const nextOverride: MotionOverride = currentReduced ? "on" : "off";
  setMotionOverride(nextOverride);
  return !currentReduced ? false : true;
}

function computeReduced(override: MotionOverride, systemReduced: boolean): boolean {
  if (override === "off") return true;
  if (override === "on") return false;
  return systemReduced;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() =>
    computeReduced(readMotionOverride(), getSystemReduced())
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => {
      setReduced(computeReduced(readMotionOverride(), getSystemReduced()));
    };
    sync();

    const mql = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    mql?.addEventListener("change", sync);
    window.addEventListener(MOTION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      mql?.removeEventListener("change", sync);
      window.removeEventListener(MOTION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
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
