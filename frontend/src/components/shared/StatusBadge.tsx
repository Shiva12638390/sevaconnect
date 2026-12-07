export function StatusBadge({ value }: { value: string }) {
  const norm = value.toLowerCase();
  const styles: Record<string, string> = {
    approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    cleared: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    open: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    in_progress: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
    full: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
    completed: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    rejected: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
    suspended: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
    flagged: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
    withdrawn: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
    not_required: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    admin: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300",
    coordinator: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
    volunteer: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
  };

  const cls = styles[norm] || "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  return (
    <span
      className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${cls}`}
    >
      {value.replace(/_/g, " ")}
    </span>
  );
}
