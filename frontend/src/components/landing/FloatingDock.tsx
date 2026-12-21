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
  const [footerVisible, setFooterVisible] = useState<boolean>(false);
  const [scrollingDown, setScrollingDown] = useState<boolean>(false);
  const [canMagnify, setCanMagnify] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let lastY = window.scrollY;
    let stopTimer: number | undefined;

    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY;
      if (y <= 16) {
        setScrollingDown(false);
      } else if (delta > 6) {
        setScrollingDown(true);
      } else if (delta < -6) {
        setScrollingDown(false);
      }
      lastY = y;

      if (stopTimer !== undefined) window.clearTimeout(stopTimer);
      stopTimer = window.setTimeout(() => {
        setScrollingDown(false);
      }, 300);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (stopTimer !== undefined) window.clearTimeout(stopTimer);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setCanMagnify(
      !reducedMotion && window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches
    );
  }, [reducedMotion]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const targets = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => el !== null
    );
    const observer =
      targets.length > 0
        ? new IntersectionObserver(
            (entries) => {
              const visible = entries
                .filter((e) => e.isIntersecting)
                .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
              if (visible[0]?.target?.id) {
                setActiveSection(visible[0].target.id);
              }
            },
            { rootMargin: "-25% 0px -45% 0px", threshold: [0.1, 0.35, 0.6] }
          )
        : null;
    targets.forEach((el) => observer?.observe(el));

    const footerEl = document.getElementById("landing-footer") || document.querySelector("footer");
    const footerObserver = footerEl
      ? new IntersectionObserver(
          (entries) => {
            setFooterVisible(entries.some((e) => e.isIntersecting));
          },
          { threshold: 0.08 }
        )
      : null;
    if (footerEl) footerObserver?.observe(footerEl);

    return () => {
      observer?.disconnect();
      footerObserver?.disconnect();
    };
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

  const isHidden = footerVisible || scrollingDown;

  return (
    <nav
      aria-label="Landing quick dock"
      data-dock-hidden={isHidden ? "true" : "false"}
      className={`no-print fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 max-w-[calc(100vw-16px)] -translate-x-1/2 transition-all duration-300 sm:bottom-[max(1rem,env(safe-area-inset-bottom))] ${
        isHidden
          ? "pointer-events-none translate-y-24 opacity-0"
          : "translate-y-0 opacity-100"
      }`}
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className="flex items-end gap-1 rounded-full border border-[#0B1719]/15 bg-white/95 px-2 py-1.5 shadow-[0_14px_38px_rgba(11,23,25,0.16)] backdrop-blur-xl dark:border-white/15 dark:bg-[#101618]/90 dark:shadow-[0_16px_44px_rgba(0,0,0,0.6)] sm:gap-2.5 sm:px-4 sm:py-2">
        {DOCK_ITEMS.map((item, idx) => {
          const Icon = item.icon;
          const isCurrent = item.id === activeSection;
          const scale = getScale(idx);
          const isHovered = hoveredIdx === idx;

          const baseClasses = `group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-[transform,colors,border-color,background-color] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3FBFAD] sm:h-11 sm:w-11 ${
            item.to
              ? "border-[#0D6B61] bg-[#0D6B61] text-white hover:bg-[#0F7F73] dark:border-[#3FBFAD] dark:bg-[#3FBFAD] dark:text-[#0B0F10] dark:hover:bg-[#52d1bf]"
              : isCurrent
                ? "border-[#0D6B61]/55 bg-[#3FBFAD]/20 text-[#0A5C53] shadow-[0_0_14px_rgba(63,191,173,0.22)] dark:border-[#3FBFAD]/80 dark:text-[#3FBFAD] dark:shadow-[0_0_16px_rgba(63,191,173,0.28)]"
                : "border-[#0B1719]/10 bg-[#0B1719]/[0.04] text-[#1A3135] hover:border-[#F28C28]/60 hover:text-[#0B1719] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#E5ECEC] dark:hover:border-[#F28C28]/60 dark:hover:text-white"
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
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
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
              <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              {activeDot}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export { Compass };
