import { useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Compass, Home, SearchX } from "lucide-react";
import { gsap, useGSAP } from "../../lib/gsap";
import { usePrefersReducedMotion } from "../../components/landing/usePrefersReducedMotion";
import { PageTransition } from "../../components/motion/MotionPrimitives";
import { Card, CardContent } from "../../components/ui/card";

export function NotFoundPage() {
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (reducedMotion || !containerRef.current) return;
      gsap.fromTo(
        ".notfound-route-arc",
        { drawSVG: "0%" },
        { drawSVG: "100%", duration: 1.15, ease: "sevaOut" }
      );
      gsap.to(".notfound-tracer", {
        motionPath: {
          path: ".notfound-route-arc",
          align: ".notfound-route-arc",
          alignOrigin: [0.5, 0.5]
        },
        duration: 3.4,
        repeat: -1,
        ease: "power1.inOut"
      });
    },
    { scope: containerRef, dependencies: [reducedMotion] }
  );

  return (
    <PageTransition>
      <div
        ref={containerRef}
        className="mx-auto flex min-h-[65vh] w-full max-w-xl items-center justify-center px-4 py-12"
      >
        <Card className="w-full overflow-hidden border border-border bg-card text-center shadow-lg">
          <CardContent className="space-y-5 p-7 sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <SearchX className="h-6 w-6" aria-hidden="true" />
            </div>

            <div aria-hidden="true" className="mx-auto max-w-xs">
              <svg viewBox="0 0 280 28" className="h-7 w-full" fill="none">
                <path
                  className="notfound-route-arc"
                  d="M8 18 C 72 4, 140 26, 208 10 C 236 4, 256 16, 272 12"
                  stroke="#0f766e"
                  strokeOpacity="0.65"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle className="notfound-tracer" cx="8" cy="18" r="3.5" fill="#f97316" />
              </svg>
            </div>

            <div className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-ember-600 dark:text-ember-400">
              Error 404 · Off Route
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              This drive isn&apos;t on our{" "}
              <span className="font-serif italic font-normal text-ember-500">map</span>
            </h1>

            <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
              The route you requested does not exist or may have been retired. Return to the main dispatch hub or locate active volunteer drives nearby.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/"
                className="group btn-tactile inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-95"
              >
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="seva-roll">
                  <span>Back Home</span>
                  <span aria-hidden="true">Back Home</span>
                </span>
              </Link>
              <Link
                to="/nearby"
                className="group btn-tactile inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-6 text-xs font-bold text-foreground hover:border-teal-600/40 hover:bg-muted"
              >
                <Compass className="h-3.5 w-3.5 text-ember-500" aria-hidden="true" />
                <span>Explore Nearby Events</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
