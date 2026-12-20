import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ToastBanner, type ToastTone } from "../shared/Toast";

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastEntry extends ToastOptions {
  id: string;
  tone: ToastTone;
}

export interface ToastContextValue {
  toast: (options: ToastOptions | string) => string;
  dismiss: (id: string) => void;
  clearAll: () => void;
}

const DEFAULT_DURATION_MS = 4500;
const MAX_VISIBLE_TOASTS = 4;

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastEntry[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const counterRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      clearTimeout(timer);
    }
    timersRef.current.clear();
    setItems([]);
  }, []);

  const toast = useCallback(
    (input: ToastOptions | string): string => {
      const normalized: ToastOptions = typeof input === "string" ? { message: input } : input;
      const message = (normalized.message || "").trim();
      if (!message) return "";

      counterRef.current += 1;
      const id = `toast-${Date.now()}-${counterRef.current}`;
      const entry: ToastEntry = {
        ...normalized,
        id,
        message,
        tone: normalized.tone ?? "info"
      };

      setItems((prev) => [...prev.slice(-(MAX_VISIBLE_TOASTS - 1)), entry]);

      const duration = normalized.durationMs ?? DEFAULT_DURATION_MS;
      if (duration > 0) {
        const timer = setTimeout(() => {
          dismiss(id);
        }, duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ toast, dismiss, clearAll }),
    [toast, dismiss, clearAll]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-20 right-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2 md:bottom-5"
      >
        {items.map((item) => (
          <ToastBanner
            key={item.id}
            open={true}
            message={item.message}
            tone={item.tone}
            actionLabel={item.actionLabel}
            onAction={item.onAction}
            onDismiss={() => dismiss(item.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const NOOP_TOAST_CONTEXT: ToastContextValue = {
  toast: () => "",
  dismiss: () => {},
  clearAll: () => {}
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  return ctx ?? NOOP_TOAST_CONTEXT;
}
