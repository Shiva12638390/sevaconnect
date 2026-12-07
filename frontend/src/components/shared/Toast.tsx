import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info" | "warning";

export interface ToastProps {
  open: boolean;
  message: string;
  tone?: ToastTone;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}

const TONE_STYLES: Record<ToastTone, string> = {
  success: "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-100",
  error: "border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/90 dark:text-rose-100",
  warning: "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-100",
  info: "border-teal-300 bg-card text-foreground dark:border-teal-700 dark:bg-slate-900 dark:text-slate-100"
};

export function ToastBanner({
  open,
  message,
  tone = "info",
  onDismiss,
  actionLabel,
  onAction
}: ToastProps) {
  const reduced = useReducedMotion();
  const Icon = tone === "success" ? CheckCircle2 : tone === "error" || tone === "warning" ? AlertCircle : Info;

  return (
    <AnimatePresence>
      {open && message && (
        <motion.div
          role={tone === "error" ? "alert" : "status"}
          aria-live={tone === "error" ? "assertive" : "polite"}
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }}
          className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-xs font-medium shadow-xl backdrop-blur-md ${TONE_STYLES[tone]}`}
        >
          <Icon className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300" aria-hidden="true" />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{message}</span>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="shrink-0 rounded-full bg-teal-700 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {actionLabel}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-full p-1 opacity-75 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
