import React from "react";
import { MotionConfig } from "framer-motion";
import { PageTransition } from "./MotionPrimitives";

export function DashboardMotionShell({
  locationKey,
  children
}: {
  locationKey: string;
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <PageTransition key={locationKey}>{children}</PageTransition>
    </MotionConfig>
  );
}
