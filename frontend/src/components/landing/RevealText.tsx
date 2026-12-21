import { useEffect, useRef, useState } from "react";
import { emitHeadingParticleForm } from "./GlobalParticleOverlay";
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
 * Word-masked slide-up typography reveal with guaranteed 1.5s fallback so headlines
 * are never stuck hidden or clipped across 360px, 390px, 768px, or desktop viewports.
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
  const [revealed, setRevealed] = useState<boolean>(immediate || reducedMotion);

  useEffect(() => {
    if (reducedMotion || immediate) {
      setRevealed(true);
      return;
    }

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }

    let fallbackTimer: number | undefined;
    let emitted = false;
    const triggerReveal = () => {
      setRevealed(true);
      if (!emitted && el) {
        emitted = true;
        const rect = el.getBoundingClientRect();
        emitHeadingParticleForm({
          text: tokens.map((t) => t.text).join(" "),
          rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          dark: document.documentElement.classList.contains("dark") || rect.top > window.innerHeight * 0.2
        });
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggerReveal();
          observer.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px -5% 0px" }
    );
    observer.observe(el);

    // Guarantee final visible state even if an observer callback is skipped on rapid scroll
    fallbackTimer = window.setTimeout(() => {
      triggerReveal();
      observer.disconnect();
    }, 1500);

    return () => {
      observer.disconnect();
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    };
  }, [immediate, reducedMotion]);

  const Tag = as;

  return (
    <Tag ref={containerRef as never} className={`leading-[1.15] ${className}`}>
      {tokens.map((token, tIdx) => {
        const words = token.text.trim().split(/\s+/);
        return (
          <span
            key={`${token.text}-${tIdx}`}
            style={token.highlight ? { paddingBottom: "0.22em" } : undefined}
            className={
              token.highlight
                ? "relative inline-block pb-1 text-[#F28C28]"
                : "inline"
            }
          >
            {words.map((word, wIdx) => (
              <span
                key={`${word}-${wIdx}`}
                className="mr-[0.26em] inline-block overflow-hidden align-bottom pb-[0.15em] leading-[1.15]"
              >
                <span
                  className="reveal-word-inner inline-block transition-all duration-500 ease-out"
                  style={{
                    transform: revealed || reducedMotion ? "translate3d(0,0,0)" : "translate3d(0,18px,0)",
                    opacity: revealed || reducedMotion ? 1 : 0,
                    transitionDelay: revealed && !reducedMotion ? `${delay * 1000 + wIdx * 35}ms` : "0ms"
                  }}
                >
                  {word}
                </span>
              </span>
            ))}
            {token.highlight ? (
              <span
                aria-hidden="true"
                className="reveal-accent-bar absolute -bottom-1.5 left-0 right-[0.26em] h-[3px] origin-left rounded-full bg-gradient-to-r from-[#F28C28] to-[#3FBFAD] transition-transform duration-500 ease-out"
                style={{
                  transform: revealed || reducedMotion ? "scaleX(1)" : "scaleX(0)",
                  transitionDelay: revealed && !reducedMotion ? `${delay * 1000 + 220}ms` : "0ms"
                }}
              />
            ) : null}
          </span>
        );
      })}
    </Tag>
  );
}
