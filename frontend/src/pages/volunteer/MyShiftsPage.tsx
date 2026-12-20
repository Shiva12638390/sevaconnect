import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, Clock, Download, MapPin, Printer } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { MotionButton, PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  formatIndianTimeRange,
  formatIndianWeekdayDate,
  formatRelativeIst
} from "../../lib/formatters";
import { getOfflineShifts, saveOfflineShifts } from "../../lib/offlineDb";
import { EventItem, ShiftItem } from "../../types";

function isEventEnded(ev?: EventItem | null): boolean {
  if (!ev) return false;
  if (ev.status === "completed" || ev.status === "cancelled" || ev.status === "draft") return true;
  const endMs = new Date(ev.end_at).getTime();
  return Number.isFinite(endMs) && endMs <= Date.now();
}

function isShiftEnded(sh: ShiftItem): boolean {
  if (sh.status === "closed") return true;
  if (sh.event && isEventEnded(sh.event)) return true;
  const endMs = new Date(sh.end_at).getTime();
  return Number.isFinite(endMs) && endMs <= Date.now();
}

export function MyShiftsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [showPast, setShowPast] = useState(false);
  const [loading, setLoading] = useState(true);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const path = showPast ? "/shifts/calendar" : "/shifts/calendar?upcoming_only=true";
      const res = await apiFetch<{ items: ShiftItem[] }>(path);
      const items = showPast ? res.items : res.items.filter((sh) => !isShiftEnded(sh));
      setShifts(items);
      setOfflineFallback(false);
      await saveOfflineShifts(items);
    } catch (err) {
      const cached = await getOfflineShifts();
      if (cached.length > 0) {
        setShifts(showPast ? cached : cached.filter((sh) => !isShiftEnded(sh)));
        setOfflineFallback(true);
      } else {
        const msg = err instanceof ApiError ? err.message : "Failed to load shifts.";
        setError(msg);
        toast({ message: msg, tone: "error" });
      }
    } finally {
      setLoading(false);
    }
  }, [showPast, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLeave = async (sh: ShiftItem) => {
    if (isShiftEnded(sh)) return;
    setLeavingId(sh.id);
    try {
      await apiFetch(`/shifts/${sh.id}/signup`, { method: "DELETE" });
      toast({ message: `Removed from shift "${sh.title}".`, tone: "info" });
      await load();
    } catch (err) {
      toast({
        message: err instanceof ApiError ? err.message : "Could not leave shift.",
        tone: "error"
      });
    } finally {
      setLeavingId(null);
    }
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
                  setDownloadingPdf(true);
                  try {
                    await downloadAuthenticatedFile("/reports/volunteers/me/schedule.pdf", "my-shift-schedule.pdf");
                    toast({ message: "Shift schedule PDF downloaded (my-shift-schedule.pdf).", tone: "success" });
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : "Failed to download schedule PDF.";
                    setError(msg);
                    toast({ message: msg, tone: "error" });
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

        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Shift schedule filter">
          <button
            type="button"
            role="tab"
            aria-selected={!showPast}
            onClick={() => setShowPast(false)}
            className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              !showPast
                ? "bg-teal-700 text-white shadow-sm"
                : "border border-border bg-card text-foreground/80 hover:bg-muted"
            }`}
          >
            Upcoming Shifts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={showPast}
            onClick={() => setShowPast(true)}
            className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              showPast
                ? "bg-teal-700 text-white shadow-sm"
                : "border border-border bg-card text-foreground/80 hover:bg-muted"
            }`}
          >
            All Shifts (Including Past)
          </button>
        </div>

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
                <div className="glass-card p-5 transition-shadow hover:shadow-md">
                  <h2 className="mb-3 text-sm font-bold text-teal-800 dark:text-teal-300">{day}</h2>
                  <div className="space-y-3">
                    {list.map((sh) => {
                      const ended = isShiftEnded(sh);
                      return (
                        <div
                          key={sh.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background/60 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500/40 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1">
                            <div title={sh.title} className="truncate text-sm font-semibold">
                              {sh.title}
                            </div>
                            {sh.event && (
                              <Link
                                to={`/events/${sh.event.id}`}
                                title={sh.event.title}
                                className="block truncate text-xs font-medium text-teal-700 hover:underline dark:text-teal-300"
                              >
                                {sh.event.title}
                              </Link>
                            )}
                            <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                              <span
                                title={formatRelativeIst(sh.start_at)}
                                className="inline-flex items-center gap-1"
                              >
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                {formatIndianTimeRange(sh.start_at, sh.end_at)}
                              </span>
                              {sh.event && (
                                <span title={sh.event.city} className="inline-flex items-center gap-1 truncate">
                                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {sh.event.city}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-3">
                            <span className="text-xs text-muted-foreground">
                              {sh.assigned_count}/{sh.capacity} filled
                            </span>
                            {ended ? (
                              <Button type="button" size="sm" disabled variant="secondary">
                                Event Ended
                              </Button>
                            ) : (
                              user?.role === "volunteer" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  loading={leavingId === sh.id}
                                  onClick={() => void handleLeave(sh)}
                                  className="border-rose-300 text-rose-800 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-200 dark:hover:bg-rose-950/50"
                                >
                                  Leave
                                </Button>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })}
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
