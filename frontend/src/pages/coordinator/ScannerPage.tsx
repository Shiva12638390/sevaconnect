import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ClipboardCheck,
  QrCode,
  RefreshCw,
  UploadCloud
} from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { AnimatedCard, PageTransition } from "../../components/motion/MotionPrimitives";
import { QrScannerBox, type QrVerificationState } from "../../components/qr/QrScannerBox";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  formatIndianDateTime,
  formatIndianTimeRange,
  formatRelativeIst
} from "../../lib/formatters";
import {
  getQueuedScans,
  PendingOfflineScan,
  queueOfflineScan,
  removeQueuedScan
} from "../../lib/offlineDb";
import { sanitizeText } from "../../lib/validation";
import { EventItem, ShiftItem } from "../../types";

interface EventQrInfo {
  event_id: string;
  event_title: string;
  token: string;
  qr_data_uri: string;
  qr_version: number;
  valid_from: string;
  valid_until: string;
}

interface ScanLogItem {
  id: string;
  scan_type?: string;
  method?: string;
  outcome?: string;
  result?: string;
  reason?: string;
  scanned_at: string;
  target_user_id?: string | null;
  actor_user_id?: string | null;
}

interface ScanVolunteerResponse {
  action: "checkin" | "checkout";
  message: string;
  volunteer?: {
    id: string;
    full_name: string;
    email?: string;
  };
  attendance?: {
    check_in_at?: string;
    check_out_at?: string | null;
    duration_hours?: number;
  };
}

function isEventEnded(ev: EventItem | undefined | null): boolean {
  if (!ev) return false;
  if (ev.status === "completed" || ev.status === "cancelled") return true;
  const endMs = new Date(ev.end_at).getTime();
  return Number.isFinite(endMs) && endMs <= Date.now();
}

export function ScannerPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const { toast } = useToast();

  const [events, setEvents] = useState<EventItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState("");
  const [action, setAction] = useState<"auto" | "checkin" | "checkout">("auto");

  const [eventQr, setEventQr] = useState<EventQrInfo | null>(null);
  const [verificationState, setVerificationState] = useState<QrVerificationState>({ status: "idle" });
  const [scanLogs, setScanLogs] = useState<ScanLogItem[]>([]);
  const [queued, setQueued] = useState<PendingOfflineScan[]>([]);
  const [rotatingQr, setRotatingQr] = useState(false);

  const contextSeqRef = useRef(0);
  const contextAbortRef = useRef<AbortController | null>(null);

  const loadBase = useCallback(async () => {
    setLoadingEvents(true);
    try {
      const query = user?.role === "admin" ? "/events" : "/events?assigned_only=true";
      const evRes = await apiFetch<{ items: EventItem[] }>(query);
      setEvents(evRes.items);
      if (evRes.items.length > 0) {
        setSelectedEventId((prev) =>
          prev && evRes.items.some((e) => e.id === prev) ? prev : evRes.items[0].id
        );
      } else {
        setSelectedEventId("");
      }
      setQueued(await getQueuedScans());
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : "Failed to load events for scanner.";
      setVerificationState({ status: "error", message: msg });
      toast({ message: msg, tone: "error" });
    } finally {
      setLoadingEvents(false);
    }
  }, [toast, user?.role]);

  const loadEventContext = useCallback(
    async (evId: string) => {
      if (contextAbortRef.current) {
        contextAbortRef.current.abort();
      }
      if (!evId) {
        setShifts([]);
        setEventQr(null);
        setScanLogs([]);
        return;
      }
      const controller = new AbortController();
      contextAbortRef.current = controller;
      const seq = ++contextSeqRef.current;

      setShifts([]);
      setSelectedShiftId("");
      setEventQr(null);
      setScanLogs([]);

      try {
        const [shRes, qrRes, logsRes] = await Promise.all([
          apiFetch<{ items: ShiftItem[] }>(`/events/${evId}/shifts`, { signal: controller.signal }),
          apiFetch<EventQrInfo>(`/qr/events/${evId}/token`, { signal: controller.signal }),
          apiFetch<{ items: ScanLogItem[] }>(`/qr/scans?event_id=${evId}&limit=30`, {
            signal: controller.signal
          })
        ]);
        if (seq !== contextSeqRef.current) return;
        setShifts(shRes.items);
        setEventQr(qrRes);
        setScanLogs(logsRes.items);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (seq !== contextSeqRef.current) return;
        const msg =
          error instanceof ApiError ? error.message : "Unable to load event QR and scan history.";
        toast({ message: msg, tone: "error" });
      }
    },
    [toast]
  );

  useEffect(() => {
    if (user) loadBase();
  }, [user, loadBase]);

  useEffect(() => {
    if (selectedEventId) {
      setVerificationState({ status: "idle" });
      loadEventContext(selectedEventId);
    }
    return () => {
      contextAbortRef.current?.abort();
    };
  }, [selectedEventId, loadEventContext]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );
  const selectedEnded = isEventEnded(selectedEvent);

  const handleVolunteerScan = async (rawToken: string) => {
    const cleanToken = sanitizeText(rawToken);
    if (!cleanToken) {
      const msg = "Empty or invalid QR payload.";
      setVerificationState({ status: "error", message: msg });
      toast({ message: msg, tone: "error" });
      return;
    }
    if (!selectedEventId || !selectedEvent) {
      const msg = "Select an event before scanning volunteer QR passes.";
      setVerificationState({ status: "error", message: msg });
      toast({ message: msg, tone: "error" });
      return;
    }
    if (selectedEnded) {
      const msg = "Event Ended: QR check-in/out is closed for this event.";
      setVerificationState({ status: "error", message: msg });
      toast({ message: msg, tone: "warning" });
      return;
    }

    setVerificationState({ status: "idle" });

    if (!navigator.onLine) {
      await queueOfflineScan({
        qr_token: cleanToken,
        event_id: selectedEventId,
        shift_id: selectedShiftId || null,
        action,
        scanned_at_offline: new Date().toISOString()
      });
      setQueued(await getQueuedScans());
      const msg = "Offline: scan queued locally as Pending Server Sync.";
      setVerificationState({ status: "verified", message: msg });
      toast({ message: msg, tone: "info" });
      return;
    }

    try {
      const res = await apiFetch<ScanVolunteerResponse>("/qr/scan-volunteer", {
        method: "POST",
        body: JSON.stringify({
          qr_token: cleanToken,
          event_id: selectedEventId,
          shift_id: selectedShiftId || null,
          action
        })
      });
      const volName = res.volunteer?.full_name || "Volunteer";
      const actLabel = res.action === "checkout" ? "Checked Out" : "Checked In";
      const tsRaw =
        res.action === "checkout"
          ? res.attendance?.check_out_at || new Date().toISOString()
          : res.attendance?.check_in_at || new Date().toISOString();
      const verifiedMsg = `Verified (${actLabel}): ${volName} · ${selectedEvent.title} · ${formatIndianDateTime(tsRaw)} IST`;
      setVerificationState({ status: "verified", message: verifiedMsg });
      toast({ message: res.message || verifiedMsg, tone: "success" });
      await loadEventContext(selectedEventId);
    } catch (error) {
      const errMsg = error instanceof ApiError ? error.message : "Scan rejected.";
      setVerificationState({ status: "error", message: errMsg });
      toast({ message: errMsg, tone: "error" });
      await loadEventContext(selectedEventId);
    }
  };

  const handleSyncQueued = async () => {
    let synced = 0;
    for (const item of queued) {
      try {
        await apiFetch("/qr/scan-volunteer", {
          method: "POST",
          body: JSON.stringify({
            qr_token: item.qr_token,
            event_id: item.event_id,
            shift_id: item.shift_id || null,
            action: item.action,
            scanned_at_offline: item.scanned_at_offline
          })
        });
        synced += 1;
      } catch {
        // Continue syncing remaining scans
      }
      await removeQueuedScan(item.id);
    }
    setQueued(await getQueuedScans());
    const msg = `Synced ${synced} offline scan(s) with server validation.`;
    setVerificationState({ status: "verified", message: msg });
    toast({ message: msg, tone: "success" });
    if (selectedEventId) await loadEventContext(selectedEventId);
  };

  const handleRotateEventQr = async () => {
    if (!selectedEventId) return;
    setRotatingQr(true);
    try {
      const next = await apiFetch<EventQrInfo>(`/qr/events/${selectedEventId}/rotate`, {
        method: "POST"
      });
      setEventQr(next);
      toast({ message: `Event QR rotated to v${next.qr_version}.`, tone: "success" });
    } catch (error) {
      toast({
        message: error instanceof ApiError ? error.message : "Failed to rotate event QR.",
        tone: "error"
      });
    } finally {
      setRotatingQr(false);
    }
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow="Field Check-In"
          title={t("pages.scannerTitle")}
          subtitle={t("pages.scannerSubtitle")}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/attendance"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-card px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ClipboardCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Roll-Call &amp; Manual Attendance
              </Link>
              {queued.length > 0 && (
                <Button
                  type="button"
                  onClick={handleSyncQueued}
                  className="bg-amber-800 text-white hover:bg-amber-900"
                >
                  <UploadCloud className="h-4 w-4" /> Sync {queued.length} Queued Offline{" "}
                  {queued.length === 1 ? "Scan" : "Scans"}
                </Button>
              )}
            </div>
          }
        />

        {!loadingEvents && events.length === 0 && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">
                {user?.role === "coordinator"
                  ? "No events are assigned to your Coordinator account yet."
                  : "No events found yet."}
              </p>
              <p>
                {user?.role === "coordinator"
                  ? "Ask an Administrator to add you under Admin → Manage Events → Assigned Coordinators before scanning attendance."
                  : "Create an event under Manage Events first to take attendance."}
              </p>
            </div>
          </div>
        )}

        <section className="glass-card grid gap-4 p-4 sm:grid-cols-3 sm:p-6">
          <div className="space-y-1.5">
            <Label htmlFor="scanner-event-select">Event</Label>
            <select
              id="scanner-event-select"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.city})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="scanner-shift-select">Shift</Label>
            <select
              id="scanner-shift-select"
              value={selectedShiftId}
              onChange={(e) => setSelectedShiftId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">All Shifts / Event General</option>
              {shifts.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.title}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="scanner-action-select">Scan Mode</Label>
            <select
              id="scanner-action-select"
              value={action}
              onChange={(e) => setAction(e.target.value as "auto" | "checkin" | "checkout")}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="auto">Auto (Check-In / Out)</option>
              <option value="checkin">Check-In Only</option>
              <option value="checkout">Check-Out Only</option>
            </select>
          </div>
        </section>

        {selectedEnded && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <span>
              <strong>Event Ended:</strong> {selectedEvent?.title} is closed. Volunteer QR check-ins are disabled.
            </span>
            <StatusBadge value="ended" label="Event Ended" />
          </div>
        )}

        {loadingEvents ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-full rounded-2xl" />
            <div className="grid gap-6 lg:grid-cols-2">
              <Skeleton className="h-72 w-full rounded-2xl" />
              <Skeleton className="h-72 w-full rounded-2xl" />
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <AnimatedCard className="glass-card min-w-0 space-y-4 p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">Scan Volunteer ID or Pass QR</h2>
                {selectedEvent && <StatusBadge value={selectedEvent.status} />}
              </div>

              <QrScannerBox
                title="Camera / QR Image Scanner"
                onScan={handleVolunteerScan}
                verificationState={verificationState}
              />

              <div className="space-y-2 pt-2">
                <h3 className="text-sm font-bold">Recent Scan History</h3>
                {scanLogs.length === 0 ? (
                  <EmptyState
                    title="No scans recorded yet"
                    description="Volunteer check-in and check-out QR scans will appear here."
                    className="py-6"
                  />
                ) : (
                  <div className="max-h-72 overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
                        <tr>
                          <th className="p-2.5 font-semibold">Method</th>
                          <th className="p-2.5 font-semibold">Reason / Details</th>
                          <th className="p-2.5 font-semibold">Outcome</th>
                          <th className="p-2.5 font-semibold">Time (IST)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {scanLogs.map((log) => {
                          const methodVal = log.scan_type || log.method || "qr";
                          const outcomeVal = log.outcome || log.result || "unknown";
                          return (
                            <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                              <td className="p-2.5 align-top">
                                <StatusBadge value={methodVal} />
                              </td>
                              <td
                                title={log.reason || "—"}
                                className="max-w-[140px] truncate p-2.5 align-top text-slate-600 dark:text-slate-300"
                              >
                                {log.reason || "—"}
                              </td>
                              <td className="whitespace-nowrap p-2.5 align-top">
                                <StatusBadge value={outcomeVal} />
                              </td>
                              <td
                                title={formatRelativeIst(log.scanned_at)}
                                className="whitespace-nowrap p-2.5 align-top text-[11px] text-slate-500 dark:text-slate-400"
                              >
                                {formatIndianDateTime(log.scanned_at)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </AnimatedCard>

            <AnimatedCard delay={0.05} className="glass-card min-w-0 space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <QrCode className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  Event Self-Check-In QR Poster
                </h2>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={rotatingQr}
                  disabled={!selectedEventId || selectedEnded}
                  onClick={handleRotateEventQr}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Rotate Event QR
                </Button>
              </div>
              {eventQr ? (
                <div className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-white/60 p-6 text-center dark:border-slate-800 dark:bg-slate-950/40">
                  <img
                    src={eventQr.qr_data_uri}
                    alt="Event Self Check-in QR"
                    className="h-48 w-48 rounded-lg bg-white p-2 shadow-sm"
                  />
                  <div title={eventQr.event_title} className="mt-3 max-w-full truncate text-sm font-bold">
                    {eventQr.event_title}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    QR v{eventQr.qr_version} · Valid window:{" "}
                    {formatIndianTimeRange(eventQr.valid_from, eventQr.valid_until)} IST
                  </div>
                  <Button
                    type="button"
                    className="no-print mt-4"
                    onClick={() => window.print()}
                  >
                    Print Event Check-In Poster
                  </Button>
                </div>
              ) : (
                <EmptyState
                  icon={<QrCode className="h-5 w-5" />}
                  title="Select an event"
                  description="Choose an event above to display its printable self check-in QR poster."
                />
              )}
            </AnimatedCard>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
