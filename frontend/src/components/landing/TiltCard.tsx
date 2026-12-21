import React, { useEffect, useRef, useState } from "react";
import { emitCardParticleForm } from "./GlobalParticleOverlay";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  cursorLabel?: string;
  maxTilt?: number;
}

/**
 * Interactive 3D perspective card tilting cleanly up to maxTilt (default 8deg) on hover
 * with a soft radial pointer glare overlay. Static when prefers-reduced-motion or touch.
 */
export function TiltCard({
  children,
  className = "",
  cursorLabel = "View",
  maxTilt = 8
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  useEffect(() => {
    if (reducedMotion || !cardRef.current || typeof IntersectionObserver === "undefined") return;
    const el = cardRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          const r = el.getBoundingClientRect();
          emitCardParticleForm({
            rect: { left: r.left, top: r.top, width: r.width, height: r.height }
          });
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reducedMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType === "touch" || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const ry = (px - 0.5) * 2 * maxTilt;
    const rx = -(py - 0.5) * 2 * maxTilt;
    setTilt({ rx, ry, gx: px * 100, gy: py * 100, active: true });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  return (
    <div
      ref={cardRef}
      data-cursor={cursorLabel}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: reducedMotion
          ? undefined
          : `perspective(1000px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
        transition: tilt.active
          ? "transform 140ms cubic-bezier(0.22, 1, 0.36, 1), border-color 300ms ease"
          : "transform 480ms cubic-bezier(0.22, 1, 0.36, 1), border-color 300ms ease"
      }}
      className={`relative overflow-hidden rounded-3xl border border-white/15 bg-[#11171A] p-6 shadow-[0_18px_48px_rgba(0,0,0,0.45)] transition-colors hover:border-[#3FBFAD]/55 ${className}`}
    >
      {/* Dynamic glare layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: tilt.active && !reducedMotion ? 1 : 0,
          background: `radial-gradient(320px circle at ${tilt.gx}% ${tilt.gy}%, rgba(63, 191, 173, 0.16), rgba(242, 140, 40, 0.08) 45%, transparent 72%)`
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
