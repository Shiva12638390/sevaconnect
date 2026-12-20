import React, { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import type { LenisRef } from "lenis/react";
import { gsap, ScrollTrigger } from "../../lib/gsap";
import { ReactLenis, useLenis, useTempus } from "../../lib/lenis";
import { useLowPowerDevice, usePrefersReducedMotion } from "./usePrefersReducedMotion";

// Tempus frame order: Lenis -1 (scroll source of truth), ScrollTrigger sync via useLenis, GSAP 10
function LenisTempusBridge({ lenisRef }: { lenisRef: React.RefObject<LenisRef | null> }) {
  const { pathname } = useLocation();
  const prevPathRef = useRef(pathname);

  useLenis(() => {
    ScrollTrigger.update();
  });

  useEffect(() => {
    gsap.ticker.lagSmoothing(0);
    gsap.ticker.remove(gsap.updateRoot);
    return () => {
      gsap.ticker.add(gsap.updateRoot);
    };
  }, []);

  useTempus(
    ({ time }) => {
      lenisRef.current?.lenis?.raf(time);
    },
    { order: -1, label: "lenis" }
  );

  useTempus(
    ({ time }) => {
      gsap.updateRoot(time / 1000);
    },
    { order: 10, label: "gsap" }
  );

  useEffect(() => {
    const onPopState = () => {
      lenisRef.current?.lenis?.reset();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [lenisRef]);

  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      lenisRef.current?.lenis?.reset();
    }
  }, [pathname, lenisRef]);

  return null;
}

export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<LenisRef | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const lowPower = useLowPowerDevice();
  const disabled = reducedMotion || lowPower;

  if (disabled) {
    return <>{children}</>;
  }

  return (
    <ReactLenis
      ref={lenisRef}
      root
      options={{
        autoRaf: false,
        lerp: 0.085,
        smoothWheel: true,
        anchors: { offset: -72 },
        autoToggle: true,
        allowNestedScroll: "smooth",
        stopInertiaOnNavigate: true,
        respectReducedMotion: true
      }}
    >
      <LenisTempusBridge lenisRef={lenisRef} />
      {children}
    </ReactLenis>
  );
}
