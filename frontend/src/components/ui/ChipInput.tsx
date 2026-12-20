import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import { normalizeText } from "@/lib/validation";

export interface ChipSuggestion {
  value: string;
  label: string;
}

export interface ChipInputProps {
  id?: string;
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  suggestions: ReadonlyArray<ChipSuggestion>;
  maxItems: number;
  maxItemLength: number;
  allowCustom?: boolean;
  placeholder?: string;
  error?: string;
  onError?: (err: string) => void;
  helperText?: string;
}

export function ChipInput({
  id,
  label,
  values,
  onChange,
  suggestions,
  maxItems,
  maxItemLength,
  allowCustom = true,
  placeholder = "Add item and press Enter...",
  error,
  onError,
  helperText
}: ChipInputProps) {
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState("");

  const activeError = error || localError;
  const suggestionLabelByValue = new Map(suggestions.map((s) => [s.value.toLowerCase(), s.label]));

  const setErr = (msg: string) => {
    setLocalError(msg);
    onError?.(msg);
  };

  const addValue = (raw: string) => {
    const cleaned = normalizeText(raw);
    if (!cleaned) return;
    if (cleaned.length > maxItemLength) {
      setErr(`Each ${label.toLowerCase()} chip must be at most ${maxItemLength} characters.`);
      return;
    }
    const lower = cleaned.toLowerCase();
    if (values.some((v) => v.toLowerCase() === lower)) {
      setDraft("");
      setErr("");
      return;
    }
    if (values.length >= maxItems) {
      setErr(`${label} may contain at most ${maxItems} chips.`);
      return;
    }
    onChange([...values, cleaned]);
    setDraft("");
    setErr("");
  };

  const toggleSuggestion = (val: string) => {
    const lower = val.toLowerCase();
    const exists = values.some((v) => v.toLowerCase() === lower);
    if (exists) {
      onChange(values.filter((v) => v.toLowerCase() !== lower));
      setErr("");
      return;
    }
    addValue(val);
  };

  const removeValue = (val: string) => {
    const lower = val.toLowerCase();
    onChange(values.filter((v) => v.toLowerCase() !== lower));
    setErr("");
  };

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-foreground">{label}</span>
        <span className="font-mono text-[11px] text-muted-foreground">
          {values.length}/{maxItems} chips
        </span>
      </div>

      {/* Selected chips */}
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-live="polite">
          {values.map((val) => {
            const display = suggestionLabelByValue.get(val.toLowerCase()) || val.replace(/_/g, " ");
            return (
              <span
                key={val}
                className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#0A5C53] px-3 py-1 text-xs font-semibold text-white shadow-sm dark:bg-[#3FBFAD] dark:text-[#06201C]"
              >
                <span className="truncate capitalize">{display}</span>
                <button
                  type="button"
                  onClick={() => removeValue(val)}
                  aria-label={`Remove ${display}`}
                  className="ml-0.5 rounded-full p-0.5 text-teal-100 hover:bg-black/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white dark:text-[#06201C] dark:hover:bg-black/15"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Custom entry when supported */}
      {allowCustom && (
        <div className="flex min-w-0 gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              id={id}
              type="text"
              value={draft}
              maxLength={maxItemLength + 5}
              onChange={(e) => {
                const next = e.target.value;
                setDraft(next);
                if (next.trim().length > maxItemLength) {
                  setLocalError(`Max ${maxItemLength} characters per chip.`);
                } else {
                  setLocalError("");
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addValue(draft.replace(/,+$/, ""));
                }
              }}
              onBlur={() => {
                if (draft.trim()) addValue(draft);
              }}
              placeholder={placeholder}
              className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <button
            type="button"
            onClick={() => addValue(draft)}
            disabled={!draft.trim() || values.length >= maxItems}
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-teal-700 bg-card px-3 text-xs font-semibold text-teal-800 transition hover:bg-teal-50 disabled:opacity-50 dark:border-teal-500 dark:text-teal-200 dark:hover:bg-teal-950/50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      )}

      {/* Suggested list */}
      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((item) => {
          const active = values.some((v) => v.toLowerCase() === item.value.toLowerCase());
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => toggleSuggestion(item.value)}
              className={`min-h-[30px] max-w-full truncate rounded-full px-3 py-1 text-[11px] font-semibold capitalize transition-colors ${
                active
                  ? "border border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-100"
                  : "border border-border bg-card text-foreground/80 hover:bg-muted"
              }`}
            >
              {active ? "✓ " : "+ "}
              {item.label}
            </button>
          );
        })}
      </div>

      {helperText && !activeError && (
        <p className="text-[11px] text-muted-foreground">{helperText}</p>
      )}
      {activeError && <p className="text-[11px] font-medium text-destructive">{activeError}</p>}
    </div>
  );
}
