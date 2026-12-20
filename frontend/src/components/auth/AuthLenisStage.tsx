import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { SmoothScrollProvider } from "../landing/SmoothScrollProvider";
import { useLenis } from "../../lib/lenis";
import { usePrefersReducedMotion } from "../landing/usePrefersReducedMotion";

export interface AuthLenisChapter {
  id: string;
  label: string;
}

interface AuthLenisStageProps {
  badge?: string;
  chapters?: AuthLenisChapter[];
  children: React.ReactNode;
}

function AuthStepBar({
  badge = "Application Progress",
  chapters
}: {
  badge?: string;
  chapters: AuthLenisChapter[];
}) {
  const lenis = useLenis();
  const reducedMotion = usePrefersReducedMotion();
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState<string>(chapters[0]?.id ?? "");

  useLenis(({ progress: p }) => {
    setProgress(p);
  });

  useEffect(() => {
    if (chapters.length === 0 || typeof IntersectionObserver === "undefined") return;
    const elements = chapters
      .map((c) => document.getElementById(c.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-20% 0px -45% 0px", threshold: [0.1, 0.4, 0.7] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [chapters]);

  if (chapters.length <= 1) {
    return null;
  }

  const scrollToChapter = (id: string) => {
    setActiveId(id);
    const target = document.getElementById(id);
    if (!target) return;
    if (lenis && !reducedMotion) {
      lenis.scrollTo(target, { offset: -96, duration: 0.9 });
    } else {
      target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    }
  };

  const scrollToEdge = (toTop: boolean) => {
    if (lenis && !reducedMotion) {
      lenis.scrollTo(toTop ? 0 : document.documentElement.scrollHeight, { duration: 1.0 });
    } else {
      window.scrollTo({
        top: toTop ? 0 : document.documentElement.scrollHeight,
        behavior: reducedMotion ? "auto" : "smooth"
      });
    }
  };

  return (
    <div className="sticky top-[68px] z-30 mx-auto mb-5 w-full max-w-2xl px-1 sm:px-0">
      <div className="overflow-hidden rounded-2xl border border-border/80 bg-card/95 shadow-sm backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <span className="text-xs font-bold uppercase tracking-[0.08em] text-foreground/80">
            {badge}
          </span>

          <nav
            aria-label="Form sections"
            className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0"
          >
            {chapters.map((chapter) => {
              const active = activeId === chapter.id;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => scrollToChapter(chapter.id)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    active
                      ? "border-[#0A5C53] bg-[#0A5C53] text-white shadow-sm dark:border-[#3FBFAD] dark:bg-[#3FBFAD] dark:text-[#06201C]"
                      : "border-border bg-background/80 text-foreground/75 hover:border-primary/60 hover:text-foreground"
                  }`}
                >
                  {chapter.label}
                </button>
              );
            })}
            <button
              type="button"
              aria-label={progress > 0.65 ? "Scroll to top of form" : "Scroll to bottom of form"}
              onClick={() => scrollToEdge(progress > 0.65)}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background/80 text-foreground/80 transition hover:border-primary hover:text-primary"
            >
              {progress > 0.65 ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
            </button>
          </nav>
        </div>
        <div aria-hidden="true" className="h-[2px] w-full bg-border/60">
          <div
            className="h-full origin-left bg-[#3FBFAD] transition-[transform] duration-100"
            style={{ transform: `scaleX(${Math.min(1, Math.max(0.04, progress)).toFixed(3)})` }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Provides smooth scrolling chrome for sign-in and onboarding pages without exposing
 * any library names or developer terminology in the interface.
 */
export function AuthLenisStage({ badge, chapters = [], children }: AuthLenisStageProps) {
  return (
    <SmoothScrollProvider>
      <div className="relative min-w-0">
        {chapters.length > 1 ? <AuthStepBar badge={badge} chapters={chapters} /> : null}
        {children}
      </div>
    </SmoothScrollProvider>
  );
}
