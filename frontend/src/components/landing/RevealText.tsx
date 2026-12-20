import { useRef } from "react";
import { gsap, useGSAP } from "../../lib/gsap";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

export interface RevealToken {
  text: string;
  highlight?: boolean;
}

interface RevealTextProps {
  tokens: RevealToken[];
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
  immediate?: boolean;
  delay?: number;
}

/**
 * Word-masked slide-up typography reveal with GSAP ScrollTrigger stagger and animated
 * orange accent underlines on key phrases ("verified field experiences", etc.).
 */
export function RevealText({
  tokens,
  as = "h2",
  className = "",
  immediate = false,
  delay = 0
}: RevealTextProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useGSAP(
    () => {
      if (reducedMotion || !containerRef.current) return;
      const words = gsap.utils.toArray<HTMLElement>(".reveal-word-inner", containerRef.current);
      const bars = gsap.utils.toArray<HTMLElement>(".reveal-accent-bar", containerRef.current);
      if (words.length === 0) return;

      const animVars: gsap.TweenVars = {
        yPercent: 0,
        opacity: 1,
        duration: 0.65,
        stagger: 0.045,
        delay,
        ease: "sevaOut"
      };

      if (!immediate) {
        animVars.scrollTrigger = {
          trigger: containerRef.current,
          start: "top 85%",
          once: true
        };
      }

      gsap.fromTo(words, { yPercent: 112, opacity: 0 }, animVars);

      if (bars.length > 0) {
        gsap.fromTo(
          bars,
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 0.6,
            delay: delay + 0.28,
            ease: "sevaOut",
            scrollTrigger: immediate
              ? undefined
              : {
                  trigger: containerRef.current,
                  start: "top 85%",
                  once: true
                }
          }
        );
      }
    },
    { scope: containerRef, dependencies: [reducedMotion, immediate, delay] }
  );

  const Tag = as;

  return (
    <Tag ref={containerRef as never} className={className}>
      {tokens.map((token, tIdx) => {
        const words = token.text.trim().split(/\s+/);
        return (
          <span
            key={`${token.text}-${tIdx}`}
            className={
              token.highlight
                ? "relative inline-block pb-1 text-[#F28C28]"
                : "inline"
            }
          >
            {words.map((word, wIdx) => (
              <span key={`${word}-${wIdx}`} className="inline-block overflow-hidden align-bottom pb-[0.08em] mr-[0.26em]">
                <span className="reveal-word-inner inline-block">{word}</span>
              </span>
            ))}
            {token.highlight ? (
              <span
                aria-hidden="true"
                className="reveal-accent-bar absolute -bottom-1.5 left-0 right-[0.26em] h-[3px] origin-left rounded-full bg-gradient-to-r from-[#F28C28] to-[#3FBFAD]"
              />
            ) : null}
          </span>
        );
      })}
    </Tag>
  );
}
