import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { usePrefersReducedMotion } from "../landing/usePrefersReducedMotion";

gsap.registerPlugin(useGSAP);

function resolveRouteLabel(pathname: string): string {
  if (pathname === "/" || pathname === "/welcome") return "SevaConnect";
  if (pathname === "/nearby") return "Nearby Map";
  if (pathname.startsWith("/events/")) return "Event Details";
  if (pathname === "/events") return "Initiatives";
  if (pathname === "/login") return "Sign In";
  if (pathname === "/register") return "Apply Now";
  if (pathname === "/reset-password") return "Reset Password";
  if (pathname === "/dashboard") return "Volunteer Hub";
  if (pathname === "/coordinator" || pathname.startsWith("/coordinator/")) return "Coordinator";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "Admin Console";
  if (pathname === "/my-qr") return "Digital QR ID";
  if (pathname === "/scanner") return "QR Scanner";
  if (pathname === "/attendance") return "Attendance";
  if (pathname === "/reports") return "Reports";
  if (pathname === "/communications") return "Communications";
  if (pathname === "/badges") return "Impact Badges";
  if (pathname === "/analytics") return "Analytics";
  if (pathname === "/shifts") return "My Shifts";
  if (pathname === "/profile") return "Profile";
  return "SevaConnect";
}

export function RouteTransitionOverlay() {
  const location = useLocation();
  const reducedMotion = usePrefersReducedMotion();

  const isFirstRender = useRef(true);
  const veilRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<HTMLDivElement | null>(null);
  const wordRef = useRef<HTMLDivElement | null>(null);
  const [transitionState, setTransitionState] = useState<{ active: boolean; label: string }>({
    active: false,
    label: ""
  });

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (reducedMotion) return;

    setTransitionState({
      active: true,
      label: resolveRouteLabel(location.pathname)
    });
  }, [location.pathname, reducedMotion]);

  useGSAP(
    () => {
      if (!transitionState.active || reducedMotion || !veilRef.current || !lineRef.current) return;

      const tl = gsap.timeline({
        onComplete: () => setTransitionState((s) => ({ ...s, active: false }))
      });

      tl.set(veilRef.current, { yPercent: 0, opacity: 1 })
        .fromTo(
          wordRef.current,
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.24, ease: "power3.out" },
          0
        )
        .fromTo(
          lineRef.current,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.36, ease: "power2.inOut" },
          0.04
        )
        .to(
          veilRef.current,
          { yPercent: -100, duration: 0.34, ease: "power3.inOut" },
          0.42
        );

      return () => {
        tl.kill();
      };
    },
    { dependencies: [transitionState.active, transitionState.label, reducedMotion] }
  );

  if (!transitionState.active || reducedMotion) return null;

  return (
    <div
      ref={veilRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#061316] px-6 text-white"
    >
      <div className="mb-3 font-mono text-xs uppercase tracking-[0.26em] text-teal-400">
        SevaConnect
      </div>
      <div
        ref={wordRef}
        className="text-center text-4xl font-extrabold tracking-tight sm:text-6xl md:text-7xl"
      >
        {transitionState.label}
      </div>
      <div className="mt-6 h-1 w-64 max-w-full overflow-hidden rounded-full bg-white/15 sm:w-96">
        <div
          ref={lineRef}
          className="h-full origin-left bg-gradient-to-r from-teal-400 via-teal-300 to-ember-500"
          style={{ transform: "scaleX(0)" }}
        />
      </div>
    </div>
  );
}
