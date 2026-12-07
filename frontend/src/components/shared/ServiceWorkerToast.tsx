import { useEffect, useRef, useState } from "react";
import { ToastBanner } from "./Toast";

/**
 * Watches service worker updates so new production deploys trigger skipWaiting
 * and surface a clear "New version available, refresh" toast without stale caches.
 */
export function ServiceWorkerToast() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const hadControllerAtLoad = Boolean(navigator.serviceWorker.controller);
    let activeReg: ServiceWorkerRegistration | undefined;

    const promptRefresh = (waiting?: ServiceWorker | null) => {
      if (waiting) {
        waitingWorkerRef.current = waiting;
      }
      setUpdateAvailable(true);
    };

    const onControllerChange = () => {
      if (hadControllerAtLoad) {
        promptRefresh(null);
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    let cleanupUpdateFound: (() => void) | undefined;

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!reg) return;
        activeReg = reg;
        if (reg.waiting && hadControllerAtLoad) {
          promptRefresh(reg.waiting);
        }

        const onUpdateFound = () => {
          const next = reg.installing;
          if (!next) return;
          const onStateChange = () => {
            if (next.state === "installed" && navigator.serviceWorker.controller) {
              promptRefresh(reg.waiting || next);
            }
          };
          next.addEventListener("statechange", onStateChange);
        };

        reg.addEventListener("updatefound", onUpdateFound);
        cleanupUpdateFound = () => reg.removeEventListener("updatefound", onUpdateFound);
      })
      .catch(() => {
        // Ignore registration check failures in unsupported private contexts
      });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && navigator.onLine && activeReg) {
        activeReg.update().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      cleanupUpdateFound?.();
    };
  }, []);

  const handleRefresh = () => {
    const waiting = waitingWorkerRef.current;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
    }
    window.location.reload();
  };

  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-50 md:bottom-5">
      <ToastBanner
        open={updateAvailable}
        tone="info"
        message="New version available — refresh to load the latest SevaConnect update."
        actionLabel="Refresh"
        onAction={handleRefresh}
        onDismiss={() => setUpdateAvailable(false)}
      />
    </div>
  );
}
