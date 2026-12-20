import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Compass,
  HeartHandshake,
  MapPin,
  MessageSquareQuote,
  Sparkles,
  Users
} from "lucide-react";
import { useLenis } from "../../lib/lenis";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

interface DockItem {
  id: string;
  label: string;
  to?: string;
  icon: typeof Sparkles;
}

const DOCK_ITEMS: DockItem[] = [
  { id: "hero", label: "Top", icon: Sparkles },
  { id: "nearby-section", label: "Nearby", icon: MapPin },
  { id: "volunteers-section", label: "Volunteers", icon: Users },
  { id: "impact-section", label: "Impact", icon: HeartHandshake },
  { id: "voices-section", label: "Voices", icon: MessageSquareQuote },
  { id: "apply-route", label: "Apply", to: "/register", icon: ArrowUpRight }
];

const SECTION_IDS = ["hero", "nearby-section", "volunteers-section", "impact-section", "voices-section"];

/**
 * Floating bottom macOS-style dock on #0B0F10:
 * - Scales hovered item 1.3x and immediate neighbors 1.15x on fine-pointer desktop.
 * - Shows floating >=14px tooltips on hover/focus.
 * - Highlights the current section via IntersectionObserver.
 */
export function FloatingDock() {
  const lenis = useLenis();
  const reducedMotion = usePrefersReducedMotion();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [activeSection, setActiveSection] = useState<string>("hero");
  const [canMagnify, setCanMagnify] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setCanMagnify(
      !reducedMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches
    );
  }, [reducedMotion]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const targets = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => el !== null
    );
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: "-25% 0px -45% 0px", threshold: [0.1, 0.35, 0.6] }
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const jumpTo = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (!el) return;
    if (lenis && !reducedMotion) {
      lenis.scrollTo(el, { offset: -72, duration: 0.9 });
    } else {
      el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    }
  };

  const getScale = (idx: number) => {
    if (!canMagnify || hoveredIdx === null) return 1;
    const dist = Math.abs(idx - hoveredIdx);
    if (dist === 0) return 1.3;
    if (dist === 1) return 1.15;
    return 1;
  };

  return (
    <nav
      aria-label="Landing quick dock"
      className="no-print fixed bottom-4 left-1/2 z-40 max-w-[calc(100vw-16px)] -translate-x-1/2"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className="flex items-end gap-1.5 rounded-full border border-white/15 bg-[#101618]/90 px-2.5 py-2 shadow-[0_16px_44px_rgba(0,0,0,0.6)] backdrop-blur-xl sm:gap-2.5 sm:px-4">
        {DOCK_ITEMS.map((item, idx) => {
          const Icon = item.icon;
          const isCurrent = item.id === activeSection;
          const scale = getScale(idx);
          const isHovered = hoveredIdx === idx;

          const baseClasses = `group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-[transform,colors,border-color,background-color] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD] sm:h-12 sm:w-12 ${
            item.to
              ? "border-[#3FBFAD] bg-[#3FBFAD] text-[#0B0F10] hover:bg-[#52d1bf]"
              : isCurrent
                ? "border-[#3FBFAD]/80 bg-[#3FBFAD]/20 text-[#3FBFAD] shadow-[0_0_16px_rgba(63,191,173,0.28)]"
                : "border-white/10 bg-white/[0.04] text-[#E5ECEC] hover:border-[#F28C28]/60 hover:text-white"
          }`;

          const transformStyle = {
            transform: `translateY(${isHovered && canMagnify ? -4 : 0}px) scale(${scale})`,
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)"
          };

          const tooltip = (
            <span
              role="tooltip"
              className="pointer-events-none absolute -top-11 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-[#0B0F10] px-3 py-1 text-sm font-semibold uppercase tracking-[0.08em] text-[#F5F7F7] shadow-lg group-hover:block group-focus-visible:block"
            >
              {item.label}
            </span>
          );

          const activeDot = !item.to && isCurrent && (
            <span
              aria-hidden="true"
              className="absolute -bottom-1 h-1 w-1 rounded-full bg-[#F28C28]"
            />
          );

          if (item.to) {
            return (
              <Link
                key={item.id}
                to={item.to}
                aria-label={item.label}
                data-cursor={item.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                style={transformStyle}
                className={baseClasses}
              >
                {tooltip}
                <Icon className="h-5 w-5" aria-hidden="true" />
              </Link>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              aria-label={`Jump to ${item.label}`}
              aria-current={isCurrent ? "location" : undefined}
              data-cursor={item.label}
              onClick={() => jumpTo(item.id)}
              onMouseEnter={() => setHoveredIdx(idx)}
              style={transformStyle}
              className={baseClasses}
            >
              {tooltip}
              <Icon className="h-5 w-5" aria-hidden="true" />
              {activeDot}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export { Compass };
