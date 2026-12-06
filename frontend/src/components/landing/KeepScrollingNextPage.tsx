import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

gsap.registerPlugin(ScrollTrigger, useGSAP);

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
  const [overscrollPct, setOverscrollPct] = useState(0);
  const navigatedRef = useRef(false);

  // GSAP ScrollTrigger fills baseline bar (0% -> 65%) as section enters view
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
      <div className="mx-auto max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-950/60 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-300">
          <span>Keep Scrolling</span>
          <ArrowDown className={`h-3.5 w-3.5 text-ember-400 ${reducedMotion ? "" : "animate-bounce"}`} />
        </div>

        <h2 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl">
          {labelEn}
        </h2>
        <p className="mt-3 text-sm text-slate-300 sm:text-base">
          Keep scrolling past the end to continue automatically, or open the interactive map now.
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
            className="btn-tactile inline-flex items-center gap-2 rounded-full bg-ember-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-ember-500/20 hover:bg-ember-600"
          >
            <span>Open Nearby Map Now</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
