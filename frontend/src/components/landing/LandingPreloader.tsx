import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

gsap.registerPlugin(useGSAP);

const SESSION_KEY = "sevaconnect_intro_v2_seen";

export function LandingPreloader({ onDone }: { onDone?: () => void }) {
  const reducedMotion = usePrefersReducedMotion();

  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
    return !sessionStorage.getItem(SESSION_KEY);
  });
  const [count, setCount] = useState(0);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (reducedMotion && visible) {
      sessionStorage.setItem(SESSION_KEY, "1");
      setVisible(false);
      onDone?.();
    }
  }, [reducedMotion, visible, onDone]);

  useGSAP(
    () => {
      if (!visible || reducedMotion || !overlayRef.current) return;

      const counter = { val: 0 };
      const tl = gsap.timeline({
        onComplete: () => {
          sessionStorage.setItem(SESSION_KEY, "1");
          setVisible(false);
          onDone?.();
        }
      });

      tl.to(counter, {
        val: 100,
        duration: 0.9,
        ease: "power2.inOut",
        onUpdate: () => {
          const rounded = Math.round(counter.val);
          setCount(rounded);
          if (barRef.current) {
            barRef.current.style.transform = `scaleX(${rounded / 100})`;
          }
        }
      }).to(
        overlayRef.current,
        {
          yPercent: -100,
          duration: 0.45,
          ease: "power3.inOut"
        },
        "+=0.08"
      );

      return () => {
        tl.kill();
      };
    },
    { dependencies: [visible, reducedMotion] }
  );

  if (!visible || reducedMotion) return null;

  return (
    <div
      ref={overlayRef}
      role="status"
      aria-live="polite"
      aria-label="Loading SevaConnect experience"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#071316] px-6 py-8 text-white sm:px-12 sm:py-12"
    >
      <div className="flex items-center justify-between text-xs uppercase tracking-[0.22em] text-teal-300/80">
        <span>SevaConnect Network</span>
        <span className="font-semibold text-ember-400">Verified NGOs</span>
      </div>

      <div className="my-auto flex flex-col items-start gap-4">
        <div className="font-mono text-6xl font-bold tracking-tighter tabular-nums sm:text-8xl md:text-9xl">
          {String(count).padStart(3, "0")}
        </div>
        <div className="h-1 w-full max-w-md overflow-hidden rounded-full bg-white/15">
          <div
            ref={barRef}
            className="h-full origin-left bg-gradient-to-r from-teal-400 via-teal-300 to-ember-500"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>Serve locally. Verify transparently.</span>
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem(SESSION_KEY, "1");
            setVisible(false);
            onDone?.();
          }}
          className="rounded-full border border-white/20 px-3 py-1 text-white/90 hover:bg-white/10"
        >
          Skip intro
        </button>
      </div>
    </div>
  );
}
