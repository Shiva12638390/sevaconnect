import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  cleared: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  success: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  verified: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  open: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  incomplete: "bg-orange-100 text-orange-900 border border-orange-300/70 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-800/70",
  adjusted: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
  in_progress: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
  full: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
  draft: "bg-slate-100 text-slate-700 border border-slate-300/70 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  completed: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  ended: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  cancelled: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  rejected: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  revoked: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  expired: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  invalid: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  error: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  failed: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  duplicate: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  outside_geofence: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  outside_window: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  suspended: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  flagged: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  withdrawn: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  not_required: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  closed: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  admin: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300",
  coordinator: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  volunteer: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  // Attendance & scan methods
  qr: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  self_qr: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  admin_qr: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  attendance_pass_qr: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  volunteer_checkin: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  volunteer_checkout: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  event_self_checkin: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  geofence: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300",
  manual: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  staff_roll_call: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  auto_checkout: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200"
};

const DISPLAY_LABELS: Record<string, string> = {
  qr: "QR",
  self_qr: "QR",
  admin_qr: "QR",
  attendance_pass_qr: "QR Pass",
  geofence: "Geofence",
  manual: "Manual",
  staff_roll_call: "Manual",
  auto_checkout: "Auto Checkout",
  incomplete: "Incomplete",
  outside_geofence: "Outside Geofence",
  outside_window: "Outside Window",
  volunteer_checkin: "QR Check-In",
  volunteer_checkout: "QR Check-Out",
  event_self_checkin: "Self QR"
};

export function StatusBadge({
  value,
  label,
  className
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const safeVal = value || "unknown";
  const norm = safeVal.toLowerCase().replace(/\s+/g, "_");
  const cls = STATUS_STYLES[norm] || "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  const display = label ?? DISPLAY_LABELS[norm] ?? safeVal.replace(/_/g, " ");
  const hasExplicitUpper = Boolean(label) || norm in DISPLAY_LABELS;

  return (
    <span
      title={display}
      className={cn(
        "inline-flex shrink-0 whitespace-nowrap items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        !hasExplicitUpper && "capitalize",
        cls,
        className
      )}
    >
      {display}
    </span>
  );
}
