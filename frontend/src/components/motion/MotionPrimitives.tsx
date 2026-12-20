import React, { useEffect, useState } from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import { formatIndianNumber } from "@/lib/formatters";
import { useRouteTransition } from "./RouteTransitionOverlay";

export function PageTransition({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const routeTransition = useRouteTransition();
  const [mountedDuringShutter] = useState(() => Boolean(routeTransition?.isTransitioning));
  const skipFade = Boolean(reduced) || mountedDuringShutter;

  return (
    <motion.div
      initial={skipFade ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: skipFade ? 0 : 0.22, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedCard({
  children,
  className = "",
  delay = 0
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  const routeTransition = useRouteTransition();
  const [mountedDuringShutter] = useState(() => Boolean(routeTransition?.isTransitioning));
  const skipFade = Boolean(reduced) || mountedDuringShutter;

  return (
    <motion.div
      initial={skipFade ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: skipFade ? 0 : 0.28, delay: skipFade ? 0 : delay, ease: "easeOut" }}
      whileHover={reduced ? undefined : { y: -2 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ScrollReveal({
  children,
  className = "",
  delay = 0
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.section
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: reduced ? 0 : 0.38, delay: reduced ? 0 : delay, ease: "easeOut" }}
      className={className}
    >
      {children}
    </motion.section>
  );
}

export function StaggerList({
  children,
  className = ""
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? "visible" : "hidden"}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduced ? 0 : 0.04
          }
        }
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = ""
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      variants={{
        hidden: reduced ? { opacity: 1 } : { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: reduced ? 0 : 0.22, ease: "easeOut" }
        }
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionButton({
  children,
  className = "",
  type = "button",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const reduced = useReducedMotion();
  return (
    <motion.button
      type={type}
      whileTap={reduced || rest.disabled ? undefined : { scale: 0.97 }}
      whileHover={reduced || rest.disabled ? undefined : { y: -1 }}
      transition={{ duration: reduced ? 0 : 0.14, ease: "easeOut" }}
      className={className}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
}

export function AnimatedCounter({
  value,
  decimals = 0,
  suffix = ""
}: {
  value: number;
  decimals?: number;
  suffix?: string;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    const controls = animate(0, value, {
      duration: 0.75,
      ease: "easeOut",
      onUpdate(latest) {
        setDisplay(latest);
      }
    });
    return () => controls.stop();
  }, [value, reduced]);

  const formatted =
    decimals > 0
      ? formatIndianNumber(display, decimals)
      : formatIndianNumber(Math.round(display), 0);
  return (
    <span>
      {formatted}
      {suffix}
    </span>
  );
}
