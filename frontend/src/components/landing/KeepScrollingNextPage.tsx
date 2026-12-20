import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { gsap, ScrollTrigger, useGSAP } from "../../lib/gsap";
import { ArrowDown, ArrowRight } from "lucide-react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

export function KeepScrollingNextPage({
  nextPath = "/nearby",
  labelEn = "Nearby Volunteer Map"
}: {
  nextPath?: string;
  labelEn?: string;
}) {
  const navigate = useNavigate();
  const reducedMotion = usePrefersReducedMotion();

  const sectionRef = useRef<HTMLElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const [overscrollPct, setOverscrollPct] = useState(0);
  const navigatedRef = useRef(false);

  // GSAP ScrollTrigger fills baseline bar (0% -> 65%) and brightens display wordmark as section enters bottom
  useGSAP(
    () => {
      if (reducedMotion || !sectionRef.current || !progressFillRef.current) return;

      gsap.fromTo(
        progressFillRef.current,
        { scaleX: 0 },
        {
          scaleX: 0.65,
          ease: "none",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 95%",
            end: "bottom bottom",
            scrub: true
          }
        }
      );

      if (titleRef.current) {
        gsap.fromTo(
          titleRef.current,
          { opacity: 0.32, y: 24, scale: 0.96 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            ease: "none",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 92%",
              end: "bottom bottom",
              scrub: 0.5
            }
          }
        );
      }
    },
    { scope: sectionRef, dependencies: [reducedMotion] }
  );

  // Bottom wheel overscroll advances final 65% -> 100% and navigates cleanly
  useEffect(() => {
    if (reducedMotion) return;

    let extra = 0;
    let decayTimer: number | undefined;

    const triggerNext = () => {
      if (navigatedRef.current) return;
      navigatedRef.current = true;
      navigate(nextPath);
    };

    const onWheel = (e: WheelEvent) => {
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (!atBottom || e.deltaY <= 0) {
        if (e.deltaY < 0 && extra > 0) {
          extra = 0;
          setOverscrollPct(0);
        }
        return;
      }

      extra = Math.min(260, extra + Math.min(e.deltaY, 90));
      const pct = Math.round((extra / 260) * 100);
      setOverscrollPct(pct);

      if (decayTimer) window.clearTimeout(decayTimer);
      decayTimer = window.setTimeout(() => {
        extra = 0;
        setOverscrollPct(0);
      }, 1200);

      if (extra >= 260) {
        triggerNext();
      }
    };

    window.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      if (decayTimer) window.clearTimeout(decayTimer);
    };
  }, [navigate, nextPath, reducedMotion]);

  return (
    <section
      ref={sectionRef}
      aria-label="Continue to next page"
      className="relative overflow-hidden border-t border-teal-500/20 bg-gradient-to-b from-[#071417] to-[#040a0c] px-4 pb-28 pt-16 text-center text-white sm:px-8 sm:pt-20"
    >
      <div className="mx-auto max-w-4xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-950/60 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-300">
          <span>Keep Scrolling</span>
          <motion.span
            aria-hidden="true"
            animate={reducedMotion ? undefined : { y: [0, 4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
            className="inline-flex"
          >
            <ArrowDown className="h-3.5 w-3.5 text-ember-400" />
          </motion.span>
        </div>

        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-10">
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-slate-400">
            Go Ahead
          </span>
          <h2
            ref={titleRef}
            className="cursor-pointer text-[clamp(2.5rem,7vw,5.25rem)] font-extrabold lowercase tracking-tight text-white transition-colors hover:text-ember-300"
            onClick={() => navigate(nextPath)}
          >
            {labelEn}
          </h2>
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-slate-400">
            Next Page
          </span>
        </div>

        <p className="mt-3 text-sm text-slate-300 sm:text-base">
          Keep scrolling past the bottom edge to jump seamlessly into live volunteer opportunities nearby.
        </p>

        {/* Scroll Progress Track */}
        <div className="mx-auto mt-7 max-w-md">
          <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-teal-300/80">
            <span>Next Page Charge</span>
            <span>{overscrollPct > 0 ? `${Math.min(100, 65 + Math.round(overscrollPct * 0.35))}%` : "Scroll"}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              ref={progressFillRef}
              className="h-full origin-left rounded-full bg-gradient-to-r from-teal-400 via-teal-300 to-ember-500 transition-[width] duration-150"
              style={
                overscrollPct > 0
                  ? {
                      transform: `scaleX(${Math.min(1, 0.65 + (overscrollPct / 100) * 0.35)})`
                    }
                  : { transform: "scaleX(0)" }
              }
            />
          </div>
        </div>

        <div className="mt-7">
          <button
            type="button"
            onClick={() => navigate(nextPath)}
            className="btn-tactile inline-flex items-center gap-2 rounded-full bg-teal-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-teal-900/30 hover:bg-teal-800"
          >
            <span>Open Nearby Map Now</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
