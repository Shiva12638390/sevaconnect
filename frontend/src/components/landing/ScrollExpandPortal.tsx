import { useEffect, useRef, useState } from "react";
import { ShieldCheck, QrCode, Navigation, Clock } from "lucide-react";
import { gsap, ScrollTrigger, MotionPathPlugin, DrawSVGPlugin, useGSAP } from "../../lib/gsap";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const MANIFESTO_WORDS = [
  "Every",
  "civic",
  "hour",
  "deserves",
  "proof",
  "that",
  "cannot",
  "be",
  "forged:",
  "100-meter",
  "geofence",
  "presence,",
  "single-use",
  "QR",
  "tokens,",
  "and",
  "IST-locked",
  "shift",
  "ledgers."
];

export function ScrollExpandPortal() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const cardsGridRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [cardsRevealed, setCardsRevealed] = useState<boolean>(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setCardsRevealed(true);
      return;
    }
    const grid = cardsGridRef.current;
    if (!grid || typeof IntersectionObserver === "undefined") {
      setCardsRevealed(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setCardsRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    observer.observe(grid);
    return () => observer.disconnect();
  }, [reducedMotion]);

  useGSAP(
    () => {
      if (reducedMotion || !sectionRef.current || !frameRef.current) return;

      const words = gsap.utils.toArray<HTMLElement>(".echo-scrub-word", sectionRef.current);
      if (words.length > 0) {
        gsap.fromTo(
          words,
          { opacity: 0.28, y: 8 },
          {
            opacity: 1,
            y: 0,
            stagger: 0.05,
            ease: "none",
            scrollTrigger: {
              trigger: ".echo-manifesto-wrap",
              start: "top 88%",
              end: "bottom 55%",
              scrub: 0.6
            }
          }
        );
      }

      if (cardsGridRef.current) {
        ScrollTrigger.create({
          trigger: cardsGridRef.current,
          start: "top 88%",
          once: true,
          onEnter: () => setCardsRevealed(true),
          onEnterBack: () => setCardsRevealed(true)
        });
      }

      // Clean non-overlapping expand scrub (no pin overlap over the manifesto heading above)
      gsap.fromTo(
        frameRef.current,
        { scale: 0.92, borderRadius: "2.2rem" },
        {
          scale: 1,
          borderRadius: "1.25rem",
          ease: "none",
          scrollTrigger: {
            trigger: frameRef.current,
            start: "top 88%",
            end: "center 50%",
            scrub: 0.7
          }
        }
      );

      const innerAura = sectionRef.current?.querySelector(".portal-ambient-scale");
      if (innerAura) {
        gsap.fromTo(
          innerAura,
          { scale: 1.08 },
          {
            scale: 1.0,
            ease: "none",
            scrollTrigger: {
              trigger: frameRef.current,
              start: "top 88%",
              end: "center 50%",
              scrub: 0.7
            }
          }
        );
      }

      const tracePath = sectionRef.current?.querySelector(".portal-signal-line");
      if (tracePath) {
        gsap.fromTo(
          tracePath,
          { drawSVG: "0%" },
          {
            drawSVG: "100%",
            ease: "none",
            scrollTrigger: {
              trigger: frameRef.current,
              start: "top 85%",
              end: "center 45%",
              scrub: 0.7
            }
          }
        );
      }

      const dot = sectionRef.current?.querySelector(".portal-signal-dot");
      const pathEl = sectionRef.current?.querySelector(".portal-signal-line");
      if (dot && pathEl) {
        gsap.to(dot, {
          motionPath: {
            path: pathEl as SVGPathElement,
            align: pathEl as SVGPathElement,
            alignOrigin: [0.5, 0.5]
          },
          duration: 3.4,
          repeat: -1,
          ease: "power1.inOut"
        });
      }

      const forceTimer = window.setTimeout(() => {
        if (words.length > 0) gsap.set(words, { opacity: 1, y: 0 });
        setCardsRevealed(true);
      }, 1500);

      return () => {
        window.clearTimeout(forceTimer);
        DrawSVGPlugin.toString();
        MotionPathPlugin.toString();
      };
    },
    { scope: sectionRef, dependencies: [reducedMotion] }
  );

  return (
    <section
      id="live-portal"
      ref={sectionRef}
      className="relative z-10 border-t border-border/70 bg-[#F3EFE6] px-4 py-[clamp(64px,10vw,120px)] text-[#121c1e] dark:bg-[#071316] dark:text-slate-100 sm:px-8"
    >
      <div className="mx-auto max-w-6xl space-y-10 sm:space-y-14">
        {/* Word-by-word scrubbed manifesto clearly separated above the expanding card */}
        <div className="echo-manifesto-wrap relative z-10 mx-auto max-w-4xl space-y-4">
          <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-teal-800 dark:text-teal-300">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            <span>Field Architecture Protocol</span>
          </div>
          <p className="font-display text-2xl font-bold leading-[1.24] tracking-tight sm:text-4xl lg:text-[2.65rem]">
            {MANIFESTO_WORDS.map((word, idx) => (
              <span key={`${word}-${idx}`} className="echo-scrub-word mr-[0.28em] inline-block">
                {word}
              </span>
            ))}
          </p>
        </div>

        {/* Non-overlapping expanding protocol stage */}
        <div className="portal-pin-stage relative z-10 mt-6 sm:mt-10">
          <div
            ref={frameRef}
            data-cursor="Expand"
            className="relative mx-auto w-full max-w-6xl overflow-hidden rounded-[2rem] border border-teal-900/15 bg-[#061317] p-6 text-white shadow-2xl dark:border-teal-400/20 sm:p-10"
          >
            <div aria-hidden="true" className="portal-ambient-scale pointer-events-none absolute inset-0">
              <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-teal-500/20 blur-3xl" />
              <div className="absolute -bottom-16 -left-16 h-64 w-64 rounded-full bg-orange-500/20 blur-3xl" />
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-teal-300">
                  Verification Protocol · Three-Step Safeguard
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  From Arrival Radius to Audited Impact PDF
                </h2>
              </div>
              <span className="rounded-full border border-orange-400/40 bg-orange-500/15 px-3.5 py-1.5 font-mono text-xs text-orange-200">
                100% IST Window-Locked
              </span>
            </div>

            <div ref={cardsGridRef} className="relative z-10 mt-8 grid gap-5 md:grid-cols-3">
              <div
                data-reveal="scroll"
                data-revealed={cardsRevealed ? "true" : "false"}
                style={{ transitionDelay: "0ms" }}
                className="seva-clip-reveal group rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition-colors hover:border-teal-400/35 hover:bg-white/[0.06]"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300 transition-transform duration-700 ease-out ${
                      cardsRevealed ? "scale-100" : "scale-110"
                    }`}
                  >
                    <Navigation className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs text-slate-400">STEP A</span>
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-white">100m Geofence Probe</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Haversine distance verification confirms venue proximity on entry and logs accurate arrival metadata with manual NGO override safety.
                </p>
                <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full w-4/5 origin-left rounded-full bg-gradient-to-r from-teal-400 to-cyan-300 transition-transform duration-700 ${
                      cardsRevealed ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </div>
              </div>

              <div
                data-reveal="scroll"
                data-revealed={cardsRevealed ? "true" : "false"}
                style={{ transitionDelay: "110ms" }}
                className="seva-clip-reveal group rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition-colors hover:border-orange-400/35 hover:bg-white/[0.06]"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/20 text-orange-300 transition-transform duration-700 ease-out ${
                      cardsRevealed ? "scale-100" : "scale-110"
                    }`}
                  >
                    <QrCode className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs text-slate-400">STEP B</span>
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-white">Signed Single-Use QR</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Works via live rear-camera scanner or uploaded PNG/JPG screenshot, tying every handshake strictly to one shift window and user.
                </p>
                <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full w-11/12 origin-left rounded-full bg-gradient-to-r from-orange-400 to-amber-300 transition-transform duration-700 ${
                      cardsRevealed ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </div>
              </div>

              <div
                data-reveal="scroll"
                data-revealed={cardsRevealed ? "true" : "false"}
                style={{ transitionDelay: "220ms" }}
                className="seva-clip-reveal group rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition-colors hover:border-emerald-400/35 hover:bg-white/[0.06]"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 transition-transform duration-700 ease-out ${
                      cardsRevealed ? "scale-100" : "scale-110"
                    }`}
                  >
                    <Clock className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs text-slate-400">STEP C</span>
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-white">Window-Capped Hours</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  No double counts or negative diffs: auto-checkout cron closes shifts at IST end and exports Noto Sans / Kannada / Devanagari reports.
                </p>
                <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-transform duration-700 ${
                      cardsRevealed ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* DrawSVG telemetry spine across the 3 protocol stages */}
            <div className="relative z-10 mt-8 hidden items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-4 py-3 md:flex">
              <ShieldCheck className="h-4 w-4 shrink-0 text-teal-400" />
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">
                Telemetry Pipeline
              </span>
              <svg viewBox="0 0 600 28" className="h-7 flex-1 overflow-visible" aria-hidden="true">
                <path
                  d="M 8 14 C 150 2, 240 26, 360 14 S 500 2, 592 14"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="2"
                />
                <path
                  className="portal-signal-line"
                  d="M 8 14 C 150 2, 240 26, 360 14 S 500 2, 592 14"
                  fill="none"
                  stroke="#14b8a6"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle className="portal-signal-dot" cx="8" cy="14" r="5" fill="#f97316" />
              </svg>
              <span className="font-mono text-[11px] text-teal-300">Audit Verified</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
