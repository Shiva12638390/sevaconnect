import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { type Location, useLocation } from "react-router-dom";
import { usePrefersReducedMotion } from "../landing/usePrefersReducedMotion";
import { ShutterTransition } from "./ShutterTransition";

export interface RouteTransitionContextValue {
  displayLocation: Location;
  isTransitioning: boolean;
  hasNavigated: boolean;
  triggerKey: number;
  notifyCovered: () => void;
  notifyComplete: () => void;
}

const RouteTransitionContext = createContext<RouteTransitionContextValue | null>(null);

export function useRouteTransition(): RouteTransitionContextValue | null {
  return useContext(RouteTransitionContext);
}

export function useDisplayLocation(): Location {
  const routerLocation = useLocation();
  const ctx = useContext(RouteTransitionContext);
  return ctx?.displayLocation ?? routerLocation;
}

export function RouteTransitionProvider({
  children,
  onRouteStart
}: {
  children: React.ReactNode;
  onRouteStart?: (pathname: string) => void;
}) {
  const location = useLocation();
  const reducedMotion = usePrefersReducedMotion();

  const [displayLocation, setDisplayLocation] = useState<Location>(location);
  const [triggerKey, setTriggerKey] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [hasNavigated, setHasNavigated] = useState(false);

  const pendingLocationRef = useRef<Location>(location);
  const lastStartedTargetRef = useRef<string>(location.pathname);
  const onRouteStartRef = useRef(onRouteStart);

  useEffect(() => {
    onRouteStartRef.current = onRouteStart;
  }, [onRouteStart]);

  useEffect(() => {
    if (location.pathname === displayLocation.pathname) {
      lastStartedTargetRef.current = location.pathname;
      pendingLocationRef.current = location;
      if (
        location.search !== displayLocation.search ||
        location.hash !== displayLocation.hash ||
        location.key !== displayLocation.key
      ) {
        setDisplayLocation(location);
      }
      return;
    }

    onRouteStartRef.current?.(location.pathname);

    if (reducedMotion) {
      setHasNavigated(true);
      lastStartedTargetRef.current = location.pathname;
      pendingLocationRef.current = location;
      setDisplayLocation(location);
      setIsTransitioning(false);
      if (!location.hash && typeof window !== "undefined") {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      }
      return;
    }

    pendingLocationRef.current = location;
    if (lastStartedTargetRef.current === location.pathname && isTransitioning) {
      return;
    }

    lastStartedTargetRef.current = location.pathname;
    setHasNavigated(true);
    setIsTransitioning(true);
    setTriggerKey((k) => k + 1);
  }, [location, displayLocation, reducedMotion, isTransitioning]);

  const notifyCovered = useCallback(() => {
    const target = pendingLocationRef.current;
    if (!target.hash && typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }
    setDisplayLocation(target);
  }, []);

  const notifyComplete = useCallback(() => {
    setIsTransitioning(false);
  }, []);

  const value = useMemo<RouteTransitionContextValue>(
    () => ({
      displayLocation,
      isTransitioning,
      hasNavigated,
      triggerKey,
      notifyCovered,
      notifyComplete
    }),
    [displayLocation, isTransitioning, hasNavigated, triggerKey, notifyCovered, notifyComplete]
  );

  return (
    <RouteTransitionContext.Provider value={value}>
      {children}
    </RouteTransitionContext.Provider>
  );
}

function StandaloneRouteTransitionOverlay() {
  const location = useLocation();
  const reducedMotion = usePrefersReducedMotion();
  const prevPathRef = useRef<string>(location.pathname);
  const [triggerKey, setTriggerKey] = useState(0);

  useEffect(() => {
    if (reducedMotion) {
      prevPathRef.current = location.pathname;
      return;
    }
    if (prevPathRef.current === location.pathname) return;
    prevPathRef.current = location.pathname;
    setTriggerKey((k) => k + 1);
  }, [location.pathname, reducedMotion]);

  return (
    <ShutterTransition
      variant="overlay"
      mode="cycle"
      triggerKey={triggerKey}
    />
  );
}

export function RouteTransitionOverlay() {
  const ctx = useRouteTransition();
  if (!ctx) {
    return <StandaloneRouteTransitionOverlay />;
  }

  return (
    <ShutterTransition
      variant="overlay"
      mode="cycle"
      triggerKey={ctx.triggerKey}
      onCovered={ctx.notifyCovered}
      onComplete={ctx.notifyComplete}
    />
  );
}
