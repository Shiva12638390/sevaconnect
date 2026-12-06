import { getCauseMeta } from "@/lib/causes";
import { cn } from "@/lib/utils";

export function CauseBadge({
  cause,
  size = "default",
  className
}: {
  cause: string | null | undefined;
  size?: "sm" | "default";
  className?: string;
}) {
  const meta = getCauseMeta(cause);
  const Icon = meta.icon;

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        meta.badgeClass,
        className
      )}
    >
      <Icon aria-hidden="true" className={cn("shrink-0", size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5", meta.iconClass)} />
      <span>{meta.label}</span>
    </span>
  );
}
