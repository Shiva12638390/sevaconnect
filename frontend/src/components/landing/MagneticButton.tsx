import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { gsap } from "../../lib/gsap";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

export type MagneticButtonVariant = "primary" | "secondary" | "tertiary";

export interface MagneticButtonProps {
  children: React.ReactNode;
  variant?: MagneticButtonVariant;
  to?: string;
  href?: string;
  onClick?: () => void;
  icon?: React.ReactNode;
  cursorLabel?: string;
  className?: string;
  ariaLabel?: string;
  type?: "button" | "submit" | "reset";
}

const MAGNET_RADIUS = 80;
const MAGNET_STRENGTH = 0.34;

/**
 * Interactive Hero / CTA control combining 80px proximity magnetic pull + spring release,
 * directional fill-sweep on hover, -2px elevation, sliding trailing arrow, active 0.97 press,
 * and a clear 2px focus-visible outline.
 */
export function MagneticButton({
  children,
  variant = "primary",
  to,
  href,
  onClick,
  icon,
  cursorLabel,
  className = "",
  ariaLabel,
  type = "button"
}: MagneticButtonProps) {
  const elRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = elRef.current;
    if (!el || reducedMotion || typeof window === "undefined") return;
    if (!window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches) return;

    const xTo = gsap.quickTo(el, "x", { duration: 0.32, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.32, ease: "power3.out" });
    let pulling = false;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const rect = el.getBoundingClientRect();
      const nearX = Math.max(rect.left, Math.min(e.clientX, rect.right));
      const nearY = Math.max(rect.top, Math.min(e.clientY, rect.bottom));
      const dist = Math.hypot(e.clientX - nearX, e.clientY - nearY);

      if (dist <= MAGNET_RADIUS) {
        pulling = true;
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const falloff = 1 - dist / (MAGNET_RADIUS + Math.max(rect.width, rect.height) * 0.25);
        xTo((e.clientX - cx) * MAGNET_STRENGTH * Math.max(0.35, falloff));
        yTo((e.clientY - cy) * MAGNET_STRENGTH * Math.max(0.35, falloff));
      } else if (pulling) {
        pulling = false;
        gsap.to(el, {
          x: 0,
          y: 0,
          duration: 0.55,
          ease: "elastic.out(1, 0.45)",
          overwrite: false
        });
      }
    };

    const resetPosition = () => {
      pulling = false;
      gsap.to(el, {
        x: 0,
        y: 0,
        duration: 0.55,
        ease: "elastic.out(1, 0.45)",
        overwrite: false
      });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", resetPosition);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", resetPosition);
      gsap.killTweensOf(el);
    };
  }, [reducedMotion]);

  const variantClasses =
    variant === "primary"
      ? "border border-[#0D6B61] bg-[#0D6B61] text-white shadow-[0_10px_28px_rgba(13,107,97,0.28)] hover:shadow-[0_14px_32px_rgba(13,107,97,0.38)] dark:border-[#3FBFAD] dark:bg-[#3FBFAD] dark:text-[#0B0F10] dark:hover:shadow-[0_12px_30px_rgba(63,191,173,0.38)]"
      : variant === "secondary"
        ? "border border-[#0B1719]/20 bg-white/95 text-[#0B1719] shadow-[0_8px_22px_rgba(11,23,25,0.08)] hover:border-[#F28C28] hover:shadow-[0_12px_28px_rgba(242,140,40,0.22)] dark:border-white/30 dark:bg-[#12191B]/90 dark:text-[#F5F7F7] dark:hover:border-[#F28C28] dark:hover:shadow-[0_12px_28px_rgba(242,140,40,0.24)]"
        : "border border-[#0D4F49]/30 bg-[#0B2E2B] text-white shadow-[0_8px_22px_rgba(11,46,43,0.22)] hover:border-[#0D6B61] hover:shadow-[0_12px_28px_rgba(13,107,97,0.3)] dark:border-white/15 dark:bg-white/[0.06] dark:text-[#E3EAEA] dark:hover:border-[#3FBFAD]/70 dark:hover:text-white";

  const sweepBg =
    variant === "primary"
      ? "bg-[#F5F7F7]/25"
      : variant === "secondary"
        ? "bg-gradient-to-r from-[#3FBFAD]/20 to-[#F28C28]/20"
        : "bg-[#3FBFAD]/15";

  const sharedClassName = `group relative inline-flex h-12 shrink-0 items-center justify-center gap-2.5 overflow-hidden rounded-full px-6 text-sm font-bold tracking-wide transition-[transform,box-shadow,border-color,color] duration-300 ease-out hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD] ${variantClasses} ${className}`;

  const content = (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 origin-left scale-x-0 transition-transform duration-300 ease-out group-hover:scale-x-100 ${sweepBg}`}
      />
      {icon ? <span className="relative z-10 inline-flex shrink-0 items-center">{icon}</span> : null}
      <span className="relative z-10 whitespace-nowrap">{children}</span>
      <ArrowRight
        aria-hidden="true"
        className="relative z-10 h-4 w-4 shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-1"
      />
    </>
  );

  if (to) {
    return (
      <Link
        ref={elRef as React.RefObject<HTMLAnchorElement>}
        to={to}
        data-magnetic="true"
        data-cursor={cursorLabel ?? (variant === "primary" ? "Apply" : variant === "secondary" ? "Explore" : "Sign In")}
        aria-label={ariaLabel}
        className={sharedClassName}
      >
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a
        ref={elRef as React.RefObject<HTMLAnchorElement>}
        href={href}
        data-magnetic="true"
        data-cursor={cursorLabel ?? "Explore"}
        aria-label={ariaLabel}
        className={sharedClassName}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      ref={elRef as React.RefObject<HTMLButtonElement>}
      type={type}
      onClick={onClick}
      data-magnetic="true"
      data-cursor={cursorLabel ?? "Action"}
      aria-label={ariaLabel}
      className={sharedClassName}
    >
      {content}
    </button>
  );
}
