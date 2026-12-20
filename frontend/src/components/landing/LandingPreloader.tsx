import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "../../lib/gsap";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

// Module-scoped flag: replays on every full browser reload/refresh (F5),
// while suppressing replay during in-app SPA route transitions (/ -> /nearby -> /).
let hasShownOnPageLoad = false;

const STATUS_SEQUENCE = [
  "SEVA · PREPARING CIVIC LAYER",
  "सेवा · MAPPING NEIGHBORHOOD NODES",
  "ಸೇವೆ · SIGNING QR TOKENS",
  "CONNECT · SYNCING IST LEDGERS",
  "READY · FIELD ENGINE ONLINE"
];

interface LandingPreloaderProps {
  onDone?: () => void;
}

/**
 * Echo-Design-Studio-EX architectural page-refresh preloader paired with
 * Echooo's staggered 5-column vertical split curtain exit for SevaConnect.
 */
export function LandingPreloader({ onDone }: LandingPreloaderProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
      return hasShownOnPageLoad;
    } catch {
      return false;
    }
  });

  const [progress, setProgress] = useState(0);
  const [statusIdx, setStatusIdx] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const atmosphereRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const emblemLayersRef = useRef<Array<SVGGElement | null>>([]);
  const topColumnsRef = useRef<Array<HTMLDivElement | null>>([]);
  const bottomColumnsRef = useRef<Array<HTMLDivElement | null>>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const progressValRef = useRef(0);
  const exitingRef = useRef(false);
  const doneCalledRef = useRef(false);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  const prevOverflowRef = useRef<string>("");
  const holdTimeoutRef = useRef<number | null>(null);
  const progressTweenRef = useRef<gsap.core.Tween | null>(null);
  const emblemTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const exitTimelineRef = useRef<gsap.core.Timeline | null>(null);

  const restoreScrollAndFinish = useCallback(() => {
    if (typeof document !== "undefined") {
      document.body.style.overflow = prevOverflowRef.current;
    }
    setDismissed(true);
    if (!doneCalledRef.current) {
      doneCalledRef.current = true;
      onDoneRef.current?.();
    }
  }, []);

  const finishIntro = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    hasShownOnPageLoad = true;

    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    progressTweenRef.current?.kill();
    emblemTimelineRef.current?.kill();

    if (reducedMotion || !rootRef.current) {
      restoreScrollAndFinish();
      return;
    }

    const tl = gsap.timeline({
      onComplete: restoreScrollAndFinish
    });
    exitTimelineRef.current = tl;

    if (contentRef.current) {
      tl.to(
        contentRef.current,
        { opacity: 0, scale: 0.96, y: -12, duration: 0.24, ease: "power2.in" },
        0
      );
    }

    if (atmosphereRef.current) {
      tl.to(atmosphereRef.current, { opacity: 0, duration: 0.24, ease: "power2.in" }, 0);
    }

    const topCols = topColumnsRef.current.filter((c): c is HTMLDivElement => c !== null);
    const bottomCols = bottomColumnsRef.current.filter((c): c is HTMLDivElement => c !== null);

    if (topCols.length > 0) {
      tl.to(
        topCols,
        {
          yPercent: -104,
          duration: 0.64,
          stagger: 0.055,
          ease: "power4.inOut"
        },
        0.12
      );
    }

    if (bottomCols.length > 0) {
      tl.to(
        bottomCols,
        {
          yPercent: 104,
          duration: 0.64,
          stagger: { each: 0.055, from: "end" },
          ease: "power4.inOut"
        },
        0.12
      );
    }
  }, [reducedMotion, restoreScrollAndFinish]);

  useEffect(() => {
    if (dismissed || reducedMotion) {
      if (!doneCalledRef.current) {
        doneCalledRef.current = true;
        onDoneRef.current?.();
      }
      if (reducedMotion && !dismissed) {
        setDismissed(true);
      }
      return;
    }

    prevOverflowRef.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    exitingRef.current = false;

    // Stacked isometric 3-layer SevaConnect SVG emblem reveal
    const layers = emblemLayersRef.current.filter((el): el is SVGGElement => el !== null);
    if (layers.length > 0) {
      const emblemTl = gsap.timeline();
      emblemTimelineRef.current = emblemTl;
      emblemTl.fromTo(
        layers,
        { y: (idx) => (idx - 1) * -14, opacity: 0, scale: 0.9 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.72,
          stagger: 0.11,
          ease: "power3.out"
        }
      );
    }

    const progressObj = { val: 0 };
    const tween = gsap.to(progressObj, {
      val: 100,
      duration: 1.55,
      ease: "power2.out",
      onUpdate: () => {
        const rounded = Math.round(progressObj.val);
        progressValRef.current = progressObj.val;
        if (rounded >= 5) {
          hasShownOnPageLoad = true;
        }
        setProgress(rounded);
        const idx = Math.min(
          STATUS_SEQUENCE.length - 1,
          Math.floor((rounded / 100) * STATUS_SEQUENCE.length)
        );
        setStatusIdx(idx);
      },
      onComplete: () => {
        progressValRef.current = 100;
        setProgress(100);
        setStatusIdx(STATUS_SEQUENCE.length - 1);
        holdTimeoutRef.current = window.setTimeout(finishIntro, 220);
      }
    });
    progressTweenRef.current = tween;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishIntro();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (holdTimeoutRef.current !== null) {
        window.clearTimeout(holdTimeoutRef.current);
        holdTimeoutRef.current = null;
      }
      progressTweenRef.current?.kill();
      emblemTimelineRef.current?.kill();
      exitTimelineRef.current?.kill();
      document.body.style.overflow = prevOverflowRef.current;
    };
  }, [dismissed, reducedMotion, finishIntro]);

  // Lightweight 2D converging civic particle ring around the center telemetry stage
  useEffect(() => {
    if (dismissed || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const cssSize = 248;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = cssSize * dpr;
    canvas.height = cssSize * dpr;
    ctx.scale(dpr, dpr);

    const particles = Array.from({ length: 92 }, (_, i) => ({
      angle: (i / 92) * Math.PI * 2,
      baseRadius: 56 + (i % 6) * 12,
      speed: 0.008 + (i % 5) * 0.0025,
      dotR: 1.15 + (i % 3) * 0.65,
      teal: i % 3 !== 0
    }));

    const render = (now: number) => {
      ctx.clearRect(0, 0, cssSize, cssSize);
      const t = now * 0.001;
      const pct = progressValRef.current / 100;
      const convergence = 1 - pct * 0.24;

      for (const p of particles) {
        p.angle += p.speed * (1 + pct * 0.35);
        const pulse = Math.sin(t * 2.4 + p.angle * 3) * 4.5;
        const r = p.baseRadius * convergence + pulse;
        const x = cssSize / 2 + Math.cos(p.angle) * r;
        const y = cssSize / 2 + Math.sin(p.angle) * r;
        ctx.beginPath();
        ctx.arc(x, y, p.dotR, 0, Math.PI * 2);
        ctx.fillStyle = p.teal ? "rgba(45, 212, 191, 0.75)" : "rgba(249, 115, 22, 0.85)";
        ctx.fill();
      }
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [dismissed, reducedMotion]);

  if (dismissed) return null;

  return (
    <div
      ref={rootRef}
      role="status"
      aria-live="polite"
      aria-label="Loading SevaConnect"
      data-preloader="active"
      className="fixed inset-0 z-[120] overflow-hidden select-none"
    >
      {/* Echo Design Studio EX 5-Column Split Architectural Curtains */}
      <div className="pointer-events-none absolute inset-0 grid grid-cols-5">
        {[0, 1, 2, 3, 4].map((col) => (
          <div key={col} className="flex h-full flex-col">
            <div
              ref={(el) => {
                topColumnsRef.current[col] = el;
              }}
              className={`h-1/2 w-full border-b border-white/[0.04] bg-[#051014] ${
                col < 4 ? "border-r border-white/[0.07]" : ""
              }`}
            />
            <div
              ref={(el) => {
                bottomColumnsRef.current[col] = el;
              }}
              className={`h-1/2 w-full bg-[#051014] ${
                col < 4 ? "border-r border-white/[0.07]" : ""
              }`}
            />
          </div>
        ))}
      </div>

      {/* Atmospheric Radial Glow + Architectural Grid Overlay */}
      <div
        ref={atmosphereRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 78% 18%, rgba(20, 184, 166, 0.16), transparent 44%), radial-gradient(circle at 22% 82%, rgba(249, 115, 22, 0.12), transparent 42%), radial-gradient(circle at 50% 50%, rgba(45, 212, 191, 0.08), transparent 52%)"
        }}
      />

      {/* Centered Loader Telemetry Stage */}
      <div
        ref={contentRef}
        className="relative z-10 flex h-full w-full flex-col items-center justify-between px-6 py-8 text-white sm:px-10 sm:py-10"
      >
        <div className="flex w-full max-w-5xl items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <span className="h-2 w-2 rounded-full bg-teal-400 shadow-[0_0_10px_rgba(45,212,191,0.8)]" />
            <span className="font-mono text-[11px] uppercase tracking-[0.26em] text-teal-300">
              SevaConnect · Civic Protocol
            </span>
          </div>
          <button
            type="button"
            onClick={finishIntro}
            aria-label="Skip intro"
            className="rounded-full border border-white/25 bg-white/10 px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-white transition hover:border-orange-400 hover:bg-orange-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            Skip intro
          </button>
        </div>

        <div className="relative flex flex-col items-center justify-center text-center">
          {/* Converging Micro-Particles Ring */}
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none h-56 w-56 opacity-90 sm:h-64 sm:w-64"
          />

          {/* Centered Animated Stacked-Layer Emblem + Wordmark + Live 0%->100% Counter */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <svg
              aria-hidden="true"
              viewBox="0 0 84 68"
              className="mb-2 h-12 w-14 sm:h-14 sm:w-16"
              fill="none"
            >
              {/* Layer 3 (Base): Field Drives - Warm Ember */}
              <g
                ref={(el) => {
                  emblemLayersRef.current[0] = el;
                }}
              >
                <path
                  d="M42 40L72 52L42 64L12 52L42 40Z"
                  fill="rgba(249, 115, 22, 0.22)"
                  stroke="#f97316"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
              </g>
              {/* Layer 2 (Middle): Coordinator Grid - Teal */}
              <g
                ref={(el) => {
                  emblemLayersRef.current[1] = el;
                }}
              >
                <path
                  d="M42 24L72 36L42 48L12 36L42 24Z"
                  fill="rgba(20, 184, 166, 0.24)"
                  stroke="#14b8a6"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
              </g>
              {/* Layer 1 (Top): Verified Community - Luminous Cyan */}
              <g
                ref={(el) => {
                  emblemLayersRef.current[2] = el;
                }}
              >
                <path
                  d="M42 8L72 20L42 32L12 20L42 8Z"
                  fill="rgba(45, 212, 191, 0.3)"
                  stroke="#99f6e4"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
              </g>
            </svg>

            <span className="font-display text-sm font-bold tracking-[0.14em] text-teal-100 sm:text-base">
              SEVACONNECT
            </span>
            <div className="mt-1 font-mono text-5xl font-extrabold tabular-nums tracking-tight text-white sm:text-6xl">
              {progress}%
            </div>
          </div>
        </div>

        <div className="w-full max-w-md space-y-3 border-t border-white/[0.08] pt-4 text-center">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.22em] text-white/55">
            <span>CIVIC FIELD ENGINE</span>
            <span className="tabular-nums text-orange-300">{String(progress).padStart(3, "0")} / 100</span>
          </div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal-200">
            {STATUS_SEQUENCE[statusIdx]}
          </p>
          <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full bg-gradient-to-r from-[#14b8a6] via-[#2dd4bf] to-[#f97316]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
