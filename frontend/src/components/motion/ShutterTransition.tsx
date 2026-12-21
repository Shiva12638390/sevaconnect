import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { emitBandParticleSweep } from "../landing/GlobalParticleOverlay";
import { usePrefersReducedMotion } from "../landing/usePrefersReducedMotion";

export type ShutterTransitionVariant = "overlay" | "band";
export type ShutterTransitionMode = "cycle" | "reveal";
export type ShutterPhase = "idle" | "covering" | "covered" | "uncovering";

export interface ShutterTransitionProps {
  /** "overlay" covers the full viewport; "band" renders an inline section divider strip. */
  variant?: ShutterTransitionVariant;
  /** "cycle" runs cover -> onCovered -> uncover; "reveal" wipes open from covered on mount. */
  mode?: ShutterTransitionMode;
  /** Incrementing key that triggers a "cycle" run when > 0. */
  triggerKey?: number;
  /** Controls active visibility for "reveal" mode (defaults to true). */
  active?: boolean;
  /** Number of vertical shutter columns (defaults to 8). */
  columns?: number;
  /** Stagger delay in milliseconds between consecutive columns. */
  staggerMs?: number;
  /** Single-column sweep duration in milliseconds. */
  barDurationMs?: number;
  /** Invoked at peak cover when all columns completely cover the viewport. */
  onCovered?: () => void;
  /** Invoked once the uncover wipe finishes and the component returns to idle. */
  onComplete?: () => void;
  className?: string;
}

export const SHUTTER_BAR_COUNT = 8;
export const SHUTTER_EXPO_EASE = "cubic-bezier(0.85, 0, 0.15, 1)";
export const SHUTTER_CYCLE_STAGGER_MS = 34;
export const SHUTTER_CYCLE_BAR_DURATION_MS = 175;
export const SHUTTER_REVEAL_STAGGER_MS = 30;
export const SHUTTER_REVEAL_BAR_DURATION_MS = 300;
export const SHUTTER_BAND_STAGGER_MS = 36;
export const SHUTTER_BAND_BAR_DURATION_MS = 420;

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function waitForAnimations(animations: Animation[], maxWaitMs: number): Promise<void> {
  if (animations.length === 0) {
    return new Promise((resolve) => window.setTimeout(resolve, maxWaitMs));
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, maxWaitMs);
    Promise.all(animations.map((anim) => anim.finished.catch(() => undefined))).then(finish);
  });
}

function waitAnimationFrames(count = 2, fallbackMs = 45): Promise<void> {
  if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, fallbackMs);
    let remaining = count;
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) finish();
      else window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  });
}

/**
 * Reusable 8-column stepped vertical shutter transition.
 * - "overlay" + "cycle": dark brand columns (#0B0F10) with teal edge hairlines cover in,
 *   invoke onCovered at full cover, then uncover out in strictly under 1 second.
 * - "overlay" + "reveal": starts covered and sweeps open rapidly (< 0.7s) on initial mount.
 * - "band": inline section divider whose 8 stepped bars wipe away on viewport entry.
 */
export function ShutterTransition({
  variant = "overlay",
  mode = "cycle",
  triggerKey = 0,
  active = true,
  columns = SHUTTER_BAR_COUNT,
  staggerMs,
  barDurationMs,
  onCovered,
  onComplete,
  className = ""
}: ShutterTransitionProps) {
  const reducedMotion = usePrefersReducedMotion();
  const barIndices = Array.from({ length: columns }, (_, i) => i);

  const bandRootRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const activeAnimsRef = useRef<Animation[]>([]);
  const runIdRef = useRef(0);

  const onCoveredRef = useRef(onCovered);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCoveredRef.current = onCovered;
  }, [onCovered]);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const [phase, setPhase] = useState<ShutterPhase>(() => {
    if (variant === "overlay" && mode === "reveal" && active && !reducedMotion) {
      return "uncovering";
    }
    return "idle";
  });
  const [bandRevealed, setBandRevealed] = useState<boolean>(() => reducedMotion);

  const resolvedStagger =
    staggerMs ??
    (variant === "band"
      ? SHUTTER_BAND_STAGGER_MS
      : mode === "reveal"
        ? SHUTTER_REVEAL_STAGGER_MS
        : SHUTTER_CYCLE_STAGGER_MS);

  const resolvedBarDuration =
    barDurationMs ??
    (variant === "band"
      ? SHUTTER_BAND_BAR_DURATION_MS
      : mode === "reveal"
        ? SHUTTER_REVEAL_BAR_DURATION_MS
        : SHUTTER_CYCLE_BAR_DURATION_MS);

  // Cancel any live animations if the component unmounts mid-wipe
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      activeAnimsRef.current.forEach((anim) => anim.cancel());
      activeAnimsRef.current = [];
    };
  }, []);

  // Inline section-transition band variant
  useEffect(() => {
    if (variant !== "band") return;
    if (reducedMotion) {
      setBandRevealed(true);
      return;
    }
    if (bandRevealed) return;

    const root = bandRootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") {
      setBandRevealed(true);
      return;
    }

    let cancelled = false;
    const playBandReveal = () => {
      const bars = barRefs.current.slice(0, columns).filter((el): el is HTMLDivElement => el !== null);
      if (bars.length === 0 || typeof bars[0].animate !== "function" || document.hidden) {
        setBandRevealed(true);
        return;
      }

      const anims = bars.map((bar, idx) =>
        bar.animate([{ transform: "translateY(0%)" }, { transform: "translateY(-100%)" }], {
          duration: resolvedBarDuration,
          delay: idx * resolvedStagger,
          easing: SHUTTER_EXPO_EASE,
          fill: "both"
        })
      );
      activeAnimsRef.current = anims;

      const totalMs = resolvedBarDuration + Math.max(0, bars.length - 1) * resolvedStagger;
      waitForAnimations(anims, totalMs + 80).then(() => {
        if (cancelled) return;
        anims.forEach((anim) => anim.cancel());
        activeAnimsRef.current = [];
        bars.forEach((bar) => {
          bar.style.transform = "translateY(-100%)";
        });
        setBandRevealed(true);
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          const rect = root.getBoundingClientRect();
          emitBandParticleSweep({ y: rect.top + rect.height * 0.5, fromLight: false });
          playBandReveal();
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(root);

    return () => {
      cancelled = true;
      observer.disconnect();
      activeAnimsRef.current.forEach((anim) => anim.cancel());
      activeAnimsRef.current = [];
    };
  }, [variant, reducedMotion, bandRevealed, columns, resolvedBarDuration, resolvedStagger]);

  // Overlay "reveal" mode (entry wipe on LandingPage mount)
  useIsomorphicLayoutEffect(() => {
    if (variant !== "overlay" || mode !== "reveal") return;

    if (!active || reducedMotion) {
      activeAnimsRef.current.forEach((anim) => anim.cancel());
      activeAnimsRef.current = [];
      setPhase("idle");
      if (active && reducedMotion) {
        onCompleteRef.current?.();
      }
      return;
    }

    const bars = barRefs.current.slice(0, columns).filter((el): el is HTMLDivElement => el !== null);
    if (bars.length === 0 || typeof bars[0].animate !== "function" || document.hidden) {
      setPhase("idle");
      onCompleteRef.current?.();
      return;
    }

    let cancelled = false;
    let completed = false;
    const currentRun = ++runIdRef.current;
    setPhase("uncovering");

    const anims = bars.map((bar, idx) =>
      bar.animate([{ transform: "translateY(0%)" }, { transform: "translateY(-100%)" }], {
        duration: resolvedBarDuration,
        delay: idx * resolvedStagger,
        easing: SHUTTER_EXPO_EASE,
        fill: "both"
      })
    );
    activeAnimsRef.current = anims;

    const totalMs = resolvedBarDuration + Math.max(0, bars.length - 1) * resolvedStagger;
    waitForAnimations(anims, totalMs + 60).then(() => {
      if (cancelled || runIdRef.current !== currentRun) return;
      completed = true;
      anims.forEach((anim) => anim.cancel());
      activeAnimsRef.current = [];
      bars.forEach((bar) => {
        bar.style.transform = "translateY(-100%)";
      });
      setPhase("idle");
      onCompleteRef.current?.();
    });

    return () => {
      cancelled = true;
      anims.forEach((anim) => anim.cancel());
      activeAnimsRef.current = [];
      if (!completed) {
        bars.forEach((bar) => {
          bar.style.transform = "translateY(0%)";
        });
      }
    };
  }, [variant, mode, active, reducedMotion, columns, resolvedBarDuration, resolvedStagger]);

  // Overlay "cycle" mode (cover -> swap while covered -> uncover)
  useIsomorphicLayoutEffect(() => {
    if (variant !== "overlay" || mode !== "cycle") return;
    if (triggerKey <= 0) return;

    let cancelled = false;
    const currentRun = ++runIdRef.current;
    const bars = barRefs.current.slice(0, columns).filter((el): el is HTMLDivElement => el !== null);

    if (reducedMotion || bars.length === 0 || typeof bars[0].animate !== "function" || document.hidden) {
      activeAnimsRef.current.forEach((anim) => anim.cancel());
      activeAnimsRef.current = [];
      bars.forEach((bar) => {
        bar.style.transform = "translateY(100%)";
      });
      setPhase("idle");
      onCoveredRef.current?.();
      onCompleteRef.current?.();
      return;
    }

    // Preserve mid-flight bar transforms if a previous cycle was interrupted
    const startTransforms = bars.map((bar, idx) => {
      const existing = activeAnimsRef.current[idx];
      if (existing) {
        try {
          existing.commitStyles();
        } catch {
          // Ignore if node has not completed layout yet
        }
        existing.cancel();
      }
      return bar.style.transform || "translateY(100%)";
    });
    activeAnimsRef.current = [];

    setPhase("covering");

    const coverAnims = bars.map((bar, idx) =>
      bar.animate([{ transform: startTransforms[idx] }, { transform: "translateY(0%)" }], {
        duration: resolvedBarDuration,
        delay: idx * resolvedStagger,
        easing: SHUTTER_EXPO_EASE,
        fill: "both"
      })
    );
    activeAnimsRef.current = coverAnims;

    const phaseMs = resolvedBarDuration + Math.max(0, bars.length - 1) * resolvedStagger;

    const runCycle = async () => {
      await waitForAnimations(coverAnims, phaseMs + 60);
      if (cancelled || runIdRef.current !== currentRun) return;

      coverAnims.forEach((anim) => anim.cancel());
      activeAnimsRef.current = [];
      bars.forEach((bar) => {
        bar.style.transform = "translateY(0%)";
      });

      setPhase("covered");
      onCoveredRef.current?.();

      // Wait two animation frames so the swapped route commits behind closed bars
      await waitAnimationFrames(2, 40);
      if (cancelled || runIdRef.current !== currentRun) return;

      setPhase("uncovering");
      const uncoverAnims = bars.map((bar, idx) =>
        bar.animate([{ transform: "translateY(0%)" }, { transform: "translateY(-100%)" }], {
          duration: resolvedBarDuration,
          delay: idx * resolvedStagger,
          easing: SHUTTER_EXPO_EASE,
          fill: "both"
        })
      );
      activeAnimsRef.current = uncoverAnims;

      await waitForAnimations(uncoverAnims, phaseMs + 60);
      if (cancelled || runIdRef.current !== currentRun) return;

      uncoverAnims.forEach((anim) => anim.cancel());
      activeAnimsRef.current = [];
      bars.forEach((bar) => {
        bar.style.transform = "translateY(100%)";
      });
      setPhase("idle");
      onCompleteRef.current?.();
    };

    void runCycle();

    return () => {
      cancelled = true;
    };
  }, [variant, mode, triggerKey, reducedMotion, columns, resolvedBarDuration, resolvedStagger]);

  if (variant === "band") {
    return (
      <div
        ref={bandRootRef}
        aria-hidden="true"
        data-shutter-variant="band"
        data-shutter-state={bandRevealed ? "idle" : "covering"}
        className={`pointer-events-none relative h-12 w-full select-none overflow-hidden bg-[#0B0F10] sm:h-14 ${className}`}
      >
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-[#3FBFAD]/45 to-transparent" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#3FBFAD]/85" />
          <span className="h-[2px] w-10 rounded-full bg-gradient-to-r from-[#3FBFAD]/70 to-[#F28C28]/75" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#F28C28]/85" />
        </div>

        <div
          className={`grid h-full w-full grid-cols-8 transition-opacity duration-150 ${
            bandRevealed ? "opacity-0" : "opacity-100"
          }`}
        >
          {barIndices.map((idx) => (
            <div
              key={idx}
              ref={(el) => {
                barRefs.current[idx] = el;
              }}
              data-shutter-bar={idx}
              className="h-full w-full border-r border-[#3FBFAD]/45 bg-[#0B0F10] shadow-[inset_0_-1px_0_rgba(63,191,173,0.22)] will-change-transform"
              style={{ transform: bandRevealed ? "translateY(-100%)" : "translateY(0%)" }}
            />
          ))}
        </div>
      </div>
    );
  }

  const isIdle = phase === "idle";
  const blockPointerEvents = mode === "cycle" && (phase === "covering" || phase === "covered");
  const defaultBarTransform =
    mode === "reveal"
      ? isIdle
        ? "translateY(-100%)"
        : "translateY(0%)"
      : phase === "covered" || phase === "uncovering"
        ? "translateY(0%)"
        : "translateY(100%)";

  return (
    <div
      aria-hidden="true"
      data-shutter-variant="overlay"
      data-shutter-mode={mode}
      data-shutter-state={phase}
      className={`fixed inset-0 select-none overflow-hidden ${
        mode === "reveal" ? "z-[115]" : "z-[120]"
      } ${blockPointerEvents ? "pointer-events-auto" : "pointer-events-none"} ${
        isIdle ? "invisible opacity-0" : "visible opacity-100"
      } ${className}`}
    >
      <div className="grid h-full w-full grid-cols-8">
        {barIndices.map((idx) => (
          <div
            key={idx}
            ref={(el) => {
              barRefs.current[idx] = el;
            }}
            data-shutter-bar={idx}
            className="h-full w-full border-r border-[#3FBFAD]/45 bg-[#0B0F10] shadow-[inset_0_1px_0_rgba(63,191,173,0.22),inset_0_-1px_0_rgba(63,191,173,0.22)] will-change-transform"
            style={{ transform: defaultBarTransform }}
          />
        ))}
      </div>
    </div>
  );
}
