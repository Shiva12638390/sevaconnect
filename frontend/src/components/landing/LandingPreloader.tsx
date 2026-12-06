import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

gsap.registerPlugin(useGSAP);

const SESSION_KEY = "sevaconnect_preloader_seen";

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
        "+=0.1"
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
      className="fixed inset-0 z-50 flex flex-col justify-between bg-ngo-950 px-6 py-8 text-cream-100 sm:px-12 sm:py-12"
    >
      <div className="flex items-center justify-between text-xs uppercase tracking-[0.22em] text-cream-200/70">
        <span>SevaConnect Network</span>
        <span>Field Portal</span>
      </div>

      <div className="my-auto flex flex-col items-start gap-4">
        <div className="font-mono text-6xl font-medium tracking-tighter tabular-nums sm:text-8xl md:text-9xl">
          {String(count).padStart(3, "0")}
        </div>
        <div className="h-px w-full max-w-md overflow-hidden bg-cream-100/15">
          <div
            ref={barRef}
            className="h-full origin-left bg-emerald-400"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-cream-200/60">
        <span>Serve locally. Verify transparently.</span>
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem(SESSION_KEY, "1");
            setVisible(false);
            onDone?.();
          }}
          className="underline underline-offset-4 hover:text-cream-50"
        >
          Skip intro
        </button>
      </div>
    </div>
  );
}
