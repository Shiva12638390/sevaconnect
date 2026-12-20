import type * as React from "react";
import { AnimatedCard, AnimatedCounter } from "@/components/motion/MotionPrimitives";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  decimals = 0,
  suffix = "",
  hint,
  icon,
  tone = "teal",
  delay = 0,
  className
}: {
  label: string;
  value: number;
  decimals?: number;
  suffix?: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "teal" | "ember" | "emerald" | "slate";
  delay?: number;
  className?: string;
}) {
  const toneDot: Record<string, string> = {
    teal: "bg-teal-600 dark:bg-teal-400",
    ember: "bg-ember-500 dark:bg-ember-400",
    emerald: "bg-emerald-600 dark:bg-emerald-400",
    slate: "bg-slate-500 dark:bg-slate-400"
  };

  const toneValue: Record<string, string> = {
    teal: "text-teal-700 dark:text-teal-300",
    ember: "text-ember-600 dark:text-ember-400",
    emerald: "text-emerald-700 dark:text-emerald-300",
    slate: "text-foreground"
  };

  return (
    <AnimatedCard
      delay={delay}
      className={cn(
        "min-w-0 overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span aria-hidden="true" className={cn("h-1.5 w-1.5 shrink-0 rounded-full", toneDot[tone])} />
          <span className="truncate">{label}</span>
        </span>
        {icon && <span className="shrink-0">{icon}</span>}
      </div>
      <div className={cn("mt-2 truncate text-2xl font-extrabold tracking-tight", toneValue[tone])}>
        <AnimatedCounter value={value} decimals={decimals} suffix={suffix} />
      </div>
      {hint && <div className="mt-1 truncate text-[11px] text-muted-foreground">{hint}</div>}
    </AnimatedCard>
  );
}
