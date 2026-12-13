import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, Clock, Download, MapPin, Printer } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { MotionButton, PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { EmptyState } from "../../components/shared/EmptyState";
import { ToastBanner } from "../../components/shared/Toast";
import { PageHeader } from "../../components/shared/PageHeader";
import { Skeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianWeekdayDate } from "../../lib/formatters";
import { getOfflineShifts, saveOfflineShifts } from "../../lib/offlineDb";
import { ShiftItem } from "../../types";

export function MyShiftsPage() {
  const { user } = useAuth();
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: ShiftItem[] }>("/shifts/calendar");
      setShifts(res.items);
      setOfflineFallback(false);
      await saveOfflineShifts(res.items);
    } catch (err) {
      const cached = await getOfflineShifts();
      if (cached.length > 0) {
        setShifts(cached);
        setOfflineFallback(true);
      } else {
        setError(err instanceof ApiError ? err.message : "Failed to load shifts.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleLeave = async (shiftId: string) => {
    await apiFetch(`/shifts/${shiftId}/signup`, { method: "DELETE" });
    load();
  };

  // Group shifts by date string for clean calendar agenda layout
  const grouped = shifts.reduce<Record<string, ShiftItem[]>>((acc, sh) => {
    const day = formatIndianWeekdayDate(sh.start_at);
    acc[day] = acc[day] || [];
    acc[day].push(sh);
    return acc;
  }, {});

  return (
    <PageTransition>
      <div className="min-w-0 space-y-5">
        <PageHeader
          eyebrow="Schedule & Overlap Guard"
          title={user?.role === "volunteer" ? "My Shift Schedule" : "Event Shifts Calendar"}
          subtitle="Automatic overlap conflict protection prevents double-booking across events."
          actions={
            <div className="no-print flex flex-wrap gap-2">
              <MotionButton
                type="button"
                disabled={downloadingPdf}
                onClick={async () => {
                  setError("");
                  setStatusMsg("");
                  setDownloadingPdf(true);
                  try {
                    await downloadAuthenticatedFile("/reports/volunteers/me/schedule.pdf", "my-shift-schedule.pdf");
                    setStatusMsg("Shift schedule PDF downloaded (my-shift-schedule.pdf).");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Failed to download schedule PDF.");
                  } finally {
                    setDownloadingPdf(false);
                  }
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-900 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{downloadingPdf ? "Generating PDF..." : "Schedule PDF"}</span>
              </MotionButton>
              <MotionButton
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </MotionButton>
            </div>
          }
        />

        {offlineFallback && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            Offline Mode: displaying your cached upcoming shift schedule.
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            {error}
          </div>
        )}
        {statusMsg && (
          <div role="status" aria-live="polite" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            {statusMsg}
          </div>
        )}
        <div className="fixed bottom-4 right-4 z-50 pointer-events-none">
          <ToastBanner open={Boolean(statusMsg)} message={statusMsg} tone="success" onDismiss={() => setStatusMsg("")} />
        </div>

        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full rounded-2xl" />
            <Skeleton className="h-36 w-full rounded-2xl" />
          </div>
        ) : Object.keys(grouped).length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-6 w-6" />}
            title="No shifts scheduled yet"
            description="Apply to an active community drive, and once your application is approved, reserve shifts without overlap conflicts."
            action={
              <>
                <Link
                  to="/events"
                  className="inline-flex h-9 items-center rounded-full bg-teal-700 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-800"
                >
                  Browse Events
                </Link>
                <Link
                  to="/nearby"
                  className="inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  Open Nearby Map
                </Link>
              </>
            }
          />
        ) : (
          <StaggerList className="space-y-4">
            {Object.entries(grouped).map(([day, list]) => (
              <StaggerItem key={day}>
                <div className="rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
                  <h2 className="mb-3 text-sm font-bold text-teal-800 dark:text-teal-300">{day}</h2>
                  <div className="space-y-3">
                    {list.map((sh) => (
                      <div
                        key={sh.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background/60 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500/40 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold [overflow-wrap:anywhere]">{sh.title}</div>
                          {sh.event && (
                            <Link
                              to={`/events/${sh.event.id}`}
                              className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-300"
                            >
                              {sh.event.title}
                            </Link>
                          )}
                          <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              {new Date(sh.start_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                              {new Date(sh.end_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                            {sh.event && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {sh.event.city}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-xs text-muted-foreground">
                            {sh.assigned_count}/{sh.capacity} filled
                          </span>
                          {user?.role === "volunteer" && (
                            <MotionButton
                              type="button"
                              onClick={() => handleLeave(sh.id)}
                              className="rounded-lg border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-200 dark:hover:bg-rose-950/50"
                            >
                              Leave
                            </MotionButton>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
      </div>
    </PageTransition>
  );
}
