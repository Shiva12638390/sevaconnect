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
  const toneBorder: Record<string, string> = {
    teal: "border-t-teal-600 dark:border-t-teal-400",
    ember: "border-t-ember-500 dark:border-t-ember-400",
    emerald: "border-t-emerald-600 dark:border-t-emerald-400",
    slate: "border-t-slate-500 dark:border-t-slate-400"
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
        "min-w-0 overflow-hidden rounded-2xl border border-border border-t-2 bg-card p-4 shadow-sm",
        toneBorder[tone],
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="truncate">{label}</span>
        {icon && <span className="shrink-0">{icon}</span>}
      </div>
      <div className={cn("mt-2 truncate text-2xl font-extrabold tracking-tight", toneValue[tone])}>
        <AnimatedCounter value={value} decimals={decimals} suffix={suffix} />
      </div>
      {hint && <div className="mt-1 truncate text-[11px] text-muted-foreground">{hint}</div>}
    </AnimatedCard>
  );
}
