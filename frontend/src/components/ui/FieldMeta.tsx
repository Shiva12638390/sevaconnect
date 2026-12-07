import { Label } from "@/components/ui/label";

export function FieldLabelWithCounter({
  htmlFor,
  label,
  requiredMark = false,
  current,
  max
}: {
  htmlFor?: string;
  label: string;
  requiredMark?: boolean;
  current: number;
  max: number;
}) {
  const over = current > max;
  return (
    <div className="mb-1.5 flex min-w-0 items-center justify-between gap-2">
      <Label htmlFor={htmlFor} requiredMark={requiredMark} className="mb-0 truncate">
        {label}
      </Label>
      <span
        className={`shrink-0 font-mono text-[11px] tabular-nums ${
          over ? "font-semibold text-destructive" : "text-muted-foreground"
        }`}
      >
        {current}/{max}
      </span>
    </div>
  );
}
