import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, ClipboardCheck, QrCode, RefreshCw, UploadCloud } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { AnimatedCard, PageTransition } from "../../components/motion/MotionPrimitives";
import { QrScannerBox } from "../../components/qr/QrScannerBox";
import { EmptyState } from "../../components/shared/EmptyState";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Skeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianTimeRange } from "../../lib/formatters";
import {
  getQueuedScans,
  PendingOfflineScan,
  queueOfflineScan,
  removeQueuedScan
} from "../../lib/offlineDb";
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
  scan_type: string;
  outcome: string;
  reason: string;
  scanned_at: string;
}

export function ScannerPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState("");
  const [action, setAction] = useState<"auto" | "checkin" | "checkout">("auto");

  const [eventQr, setEventQr] = useState<EventQrInfo | null>(null);
  const [scanResult, setScanResult] = useState<string>("");
  const [scanErr, setScanErr] = useState<string>("");
  const [scanLogs, setScanLogs] = useState<ScanLogItem[]>([]);
  const [queued, setQueued] = useState<PendingOfflineScan[]>([]);

  const loadBase = async () => {
    setLoadingEvents(true);
    setScanErr("");
    try {
      const query = user?.role === "admin" ? "/events" : "/events?assigned_only=true";
      const evRes = await apiFetch<{ items: EventItem[] }>(query);
      setEvents(evRes.items);
      if (evRes.items.length > 0) {
        setSelectedEventId((prev) => (prev && evRes.items.some((e) => e.id === prev) ? prev : evRes.items[0].id));
      } else {
        setSelectedEventId("");
      }
      setQueued(await getQueuedScans());
    } catch (error) {
      setScanErr(error instanceof ApiError ? error.message : "Failed to load events for scanner.");
    } finally {
      setLoadingEvents(false);
    }
  };

  const loadEventContext = async (evId: string) => {
    if (!evId) return;
    try {
      const [shRes, qrRes, logsRes] = await Promise.all([
        apiFetch<{ items: ShiftItem[] }>(`/events/${evId}/shifts`),
        apiFetch<EventQrInfo>(`/qr/events/${evId}/token`),
        apiFetch<{ items: ScanLogItem[] }>(`/qr/scans?event_id=${evId}&limit=20`)
      ]);
      setShifts(shRes.items);
      setEventQr(qrRes);
      setScanLogs(logsRes.items);
    } catch (error) {
      setScanErr(error instanceof ApiError ? error.message : "Unable to load event QR and scan history.");
    }
  };

  useEffect(() => {
    if (user) loadBase();
  }, [user?.role]);

  useEffect(() => {
    if (selectedEventId) loadEventContext(selectedEventId);
  }, [selectedEventId]);

  const handleVolunteerScan = async (qrToken: string) => {
    if (!selectedEventId) {
      setScanErr("Select an assigned event before scanning volunteer QR passes.");
      return;
    }
    setScanResult("");
    setScanErr("");

    if (!navigator.onLine) {
      await queueOfflineScan({
        qr_token: qrToken,
        event_id: selectedEventId,
        shift_id: selectedShiftId || null,
        action,
        scanned_at_offline: new Date().toISOString()
      });
      setQueued(await getQueuedScans());
      setScanResult("Offline: scan queued locally as Pending Server Sync.");
      return;
    }

    try {
      const res = await apiFetch<{ message: string }>("/qr/scan-volunteer", {
        method: "POST",
        body: JSON.stringify({
          qr_token: qrToken,
          event_id: selectedEventId,
          shift_id: selectedShiftId || null,
          action
        })
      });
      setScanResult(res.message);
      loadEventContext(selectedEventId);
    } catch (error) {
      setScanErr(error instanceof ApiError ? error.message : "Scan rejected.");
      loadEventContext(selectedEventId);
    }
  };

  const handleSyncQueued = async () => {
    setScanErr("");
    setScanResult("");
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
        // Still remove handled/rejected scan after attempt or report
      }
      await removeQueuedScan(item.id);
    }
    setQueued(await getQueuedScans());
    setScanResult(`Synced ${synced} offline scan(s) with server validation.`);
    if (selectedEventId) loadEventContext(selectedEventId);
  };

  const handleRotateEventQr = async () => {
    if (!selectedEventId) return;
    const next = await apiFetch<EventQrInfo>(`/qr/events/${selectedEventId}/rotate`, { method: "POST" });
    setEventQr(next);
  };

  return (
    <PageTransition>
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("pages.scannerTitle")}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("pages.scannerSubtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/attendance"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ClipboardCheck className="h-4 w-4 text-teal-600" />
            Roll-Call &amp; Manual Attendance
          </Link>
          {queued.length > 0 && (
            <button
              type="button"
              onClick={handleSyncQueued}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-800 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-900"
            >
              <UploadCloud className="h-4 w-4" /> Sync {queued.length} Queued Offline {queued.length === 1 ? "Scan" : "Scans"}
            </button>
          )}
        </div>
      </div>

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
                ? "Ask an Administrator to add you under Admin -> Manage Events -> Assigned Coordinators before scanning attendance."
                : "Create an event under Manage Events first to take attendance."}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3">
        <select
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title} ({ev.city})
            </option>
          ))}
        </select>
        <select
          value={selectedShiftId}
          onChange={(e) => setSelectedShiftId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">All Shifts / Event General</option>
          {shifts.map((sh) => (
            <option key={sh.id} value={sh.id}>
              {sh.title}
            </option>
          ))}
        </select>
        <select
          value={action}
          onChange={(e) => setAction(e.target.value as "auto" | "checkin" | "checkout")}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="auto">Auto (Check-In / Out)</option>
          <option value="checkin">Check-In Only</option>
          <option value="checkout">Check-Out Only</option>
        </select>
      </div>

      {scanResult && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{scanResult}</span>
        </div>
      )}
      {scanErr && (
        <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {scanErr}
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
        <AnimatedCard className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold">Scan Volunteer ID QR</h2>
          <QrScannerBox title="Camera / QR Image Scanner" onScan={handleVolunteerScan} />

          <h3 className="pt-2 text-sm font-bold">Recent Scan Audit Ledger</h3>
          <div className="max-h-56 space-y-2 overflow-y-auto">
            {scanLogs.length === 0 ? (
              <EmptyState
                title="No scans recorded yet"
                description="Volunteer check-in and check-out QR scans will appear in this audit ledger."
                className="py-6"
              />
            ) : scanLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-800">
                <div>
                  <div className="font-semibold capitalize">{log.scan_type.replace(/_/g, " ")}</div>
                  <div className="text-slate-500">{log.reason}</div>
                </div>
                <StatusBadge value={log.outcome} />
              </div>
            ))}
          </div>
        </AnimatedCard>

        <AnimatedCard delay={0.05} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <QrCode className="h-4 w-4 text-teal-600" />
              Event Self-Check-In QR Poster
            </h2>
            <button
              type="button"
              onClick={handleRotateEventQr}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
            >
              <RefreshCw className="h-3 w-3" /> Rotate Event QR
            </button>
          </div>
          {eventQr && (
            <div className="flex flex-col items-center rounded-xl border border-slate-200 p-5 text-center dark:border-slate-800">
              <img src={eventQr.qr_data_uri} alt="Event Self Check-in QR" className="h-48 w-48 rounded-lg bg-white p-2" />
              <div className="mt-3 text-sm font-bold">{eventQr.event_title}</div>
              <div className="mt-1 text-xs text-slate-500">
                QR v{eventQr.qr_version} • Valid window: {formatIndianTimeRange(eventQr.valid_from, eventQr.valid_until)}
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print mt-4 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Print Event Check-In Poster
              </button>
            </div>
          )}
        </AnimatedCard>
      </div>
      )}
    </div>
    </PageTransition>
  );
}
