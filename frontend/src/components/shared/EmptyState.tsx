import type * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border bg-card/80 px-6 py-12 text-center shadow-sm",
        className
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 h-32 w-56 rounded-full bg-gradient-to-br from-teal-500/10 via-transparent to-ember-500/10 blur-2xl"
      />
      <div className="relative mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-teal-200/80 bg-teal-50 text-teal-800 shadow-sm dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200">
        {icon || (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="9" strokeDasharray="3 3" />
            <path d="M12 8v4l2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <h3 className="relative text-sm font-bold text-foreground">{title}</h3>
      {description && (
        <p className="relative mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="relative mt-5 flex flex-wrap justify-center gap-2.5">{action}</div>}
    </div>
  );
}
