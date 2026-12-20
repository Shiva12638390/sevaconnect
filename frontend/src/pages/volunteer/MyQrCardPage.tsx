import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  KeyRound,
  LocateFixed,
  QrCode,
  RefreshCw,
  ShieldCheck,
  WifiOff
} from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { AnimatedCard, MotionButton, PageTransition } from "../../components/motion/MotionPrimitives";
import { EmptyState } from "../../components/shared/EmptyState";
import { QrScannerBox } from "../../components/qr/QrScannerBox";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  formatIndianDate,
  formatIndianDateTime,
  formatIndianTimeRange,
  formatRelativeIst
} from "../../lib/formatters";
import { clearOfflineQr, getOfflineQr, OfflineQrRecord, saveOfflineQr } from "../../lib/offlineDb";
import { ApplicationItem, EventItem } from "../../types";

interface QrIdResponse {
  token: string;
  qr_data_uri: string;
  qr_version: number;
  grace_until?: string | null;
  expires_at: string;
  volunteer: OfflineQrRecord["volunteer"];
}

interface EventPassResponse {
  event_id: string;
  event_title: string;
  token: string;
  qr_data_uri: string;
  valid_from: string;
  valid_until: string;
  expires_at: string;
}

interface AttendanceRecord {
  id: string;
  event_id: string;
  check_in_at: string;
  check_out_at: string | null;
  duration_hours: number;
  method: string;
  checkout_method?: string | null;
  approval_status: string;
}

function isEventEnded(ev?: EventItem | null): boolean {
  if (!ev) return true;
  if (ev.status === "completed" || ev.status === "cancelled" || ev.status === "draft") return true;
  const endMs = new Date(ev.end_at).getTime();
  return Number.isFinite(endMs) && endMs <= Date.now();
}

function formatMethodLabel(method?: string | null, checkoutMethod?: string | null, approvalStatus?: string): string {
  if (checkoutMethod === "auto_checkout" || approvalStatus === "incomplete") return "Auto Checkout";
  const m = (method || "").toLowerCase();
  if (m.includes("geofence")) return "Geofence";
  if (m.includes("qr") || m.includes("pass")) return "QR";
  return "Manual";
}

function formatCountdown(expiresAtIso: string, nowMs: number): string {
  const expMs = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(expMs)) return "—";
  const diffSec = Math.max(0, Math.floor((expMs - nowMs) / 1000));
  if (diffSec === 0) return "Expired";
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

export function MyQrCardPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryEventId = searchParams.get("eventId") || "";

  const [qrData, setQrData] = useState<QrIdResponse | null>(null);
  const [loadingQr, setLoadingQr] = useState(true);
  const [offlineCached, setOfflineCached] = useState(false);
  const [cachedAt, setCachedAt] = useState<string>("");
  const [checkInMsg, setCheckInMsg] = useState("");
  const [err, setErr] = useState("");
  const [showIdToken, setShowIdToken] = useState(false);

  // Single-use attendance pass & event-scoped geofence state
  const [confirmedApps, setConfirmedApps] = useState<ApplicationItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(queryEventId);
  const [eventPass, setEventPass] = useState<EventPassResponse | null>(null);
  const [loadingPass, setLoadingPass] = useState(false);
  const [passError, setPassError] = useState("");
  const [showPassToken, setShowPassToken] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [scopedAttendance, setScopedAttendance] = useState<AttendanceRecord[]>([]);
  const [geoPinging, setGeoPinging] = useState(false);
  const [geoMessage, setGeoMessage] = useState("");

  const passSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadQr = useCallback(async () => {
    setLoadingQr(true);
    setErr("");
    try {
      const res = await apiFetch<QrIdResponse>("/qr/my-id-token");
      setQrData(res);
      setOfflineCached(false);
      setCachedAt(new Date().toISOString());
      await saveOfflineQr({
        userId: res.volunteer.id,
        token: res.token,
        qrDataUri: res.qr_data_uri,
        qrVersion: res.qr_version,
        expiresAt: res.expires_at,
        graceUntil: res.grace_until,
        volunteer: res.volunteer
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        await clearOfflineQr();
        setQrData(null);
        setErr(error.message);
        return;
      }
      const cached = await getOfflineQr();
      if (cached && (!user || cached.userId === user.id)) {
        setQrData({
          token: cached.token,
          qr_data_uri: cached.qrDataUri,
          qr_version: cached.qrVersion,
          grace_until: cached.graceUntil,
          expires_at: cached.expiresAt,
          volunteer: cached.volunteer
        });
        setOfflineCached(true);
        setCachedAt(cached.cachedAt);
      } else {
        const msg = error instanceof ApiError ? error.message : "Unable to load QR code.";
        setErr(msg);
      }
    } finally {
      setLoadingQr(false);
    }
  }, [user]);

  const loadConfirmedEvents = useCallback(async () => {
    if (!user || user.role !== "volunteer") return;
    try {
      const res = await apiFetch<{ items: ApplicationItem[] }>("/applications/me");
      const activeApproved = res.items.filter(
        (app) => app.status === "approved" && app.event && !isEventEnded(app.event)
      );
      setConfirmedApps(activeApproved);
      setSelectedEventId((prev) => {
        if (prev && activeApproved.some((a) => a.event_id === prev)) return prev;
        if (queryEventId && activeApproved.some((a) => a.event_id === queryEventId)) return queryEventId;
        return activeApproved[0]?.event_id || "";
      });
    } catch {
      // Offline or unauthenticated
    }
  }, [user, queryEventId]);

  useEffect(() => {
    void loadQr();
    void loadConfirmedEvents();
  }, [loadQr, loadConfirmedEvents]);

  const selectedEvent = useMemo(
    () => confirmedApps.find((a) => a.event_id === selectedEventId)?.event || null,
    [confirmedApps, selectedEventId]
  );

  const loadEventPassAndAttendance = useCallback(
    async (evId: string) => {
      const seq = ++passSeqRef.current;
      // Reset stale state immediately when switching events
      setEventPass(null);
      setPassError("");
      setScopedAttendance([]);
      setGeoMessage("");
      if (!evId) return;

      setLoadingPass(true);
      try {
        const [passRes, attRes] = await Promise.all([
          apiFetch<EventPassResponse>(`/qr/events/${encodeURIComponent(evId)}/pass`),
          apiFetch<{ items: AttendanceRecord[] }>(`/attendance/me?event_id=${encodeURIComponent(evId)}`)
        ]);
        if (seq !== passSeqRef.current) return;
        setEventPass(passRes);
        setScopedAttendance(attRes.items.filter((att) => att.event_id === evId));
      } catch (error) {
        if (seq !== passSeqRef.current) return;
        const msg = error instanceof ApiError ? error.message : "Could not generate single-use pass.";
        setPassError(msg);
      } finally {
        if (seq === passSeqRef.current) setLoadingPass(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedEventId) {
      void loadEventPassAndAttendance(selectedEventId);
    } else {
      setEventPass(null);
      setScopedAttendance([]);
    }
  }, [selectedEventId, loadEventPassAndAttendance]);

  const handleSelectEvent = (evId: string) => {
    setSelectedEventId(evId);
    if (evId) setSearchParams({ eventId: evId }, { replace: true });
  };

  const handleRotate = async () => {
    setErr("");
    try {
      const res = await apiFetch<QrIdResponse>("/qr/my-id-token/rotate", { method: "POST" });
      setQrData(res);
      setOfflineCached(false);
      await saveOfflineQr({
        userId: res.volunteer.id,
        token: res.token,
        qrDataUri: res.qr_data_uri,
        qrVersion: res.qr_version,
        expiresAt: res.expires_at,
        graceUntil: res.grace_until,
        volunteer: res.volunteer
      });
      toast({ message: `QR rotated to v${res.qr_version}. Old passes revoked.`, tone: "success" });
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : "Rotation failed.";
      setErr(msg);
      toast({ message: msg, tone: "error" });
    }
  };

  const handleSelfCheckIn = async (eventQrToken: string) => {
    setErr("");
    setCheckInMsg("");
    const submitWithCoords = async (lat?: number, lng?: number) => {
      try {
        const res = await apiFetch<{ message: string }>("/qr/self-checkin", {
          method: "POST",
          body: JSON.stringify({ qr_token: eventQrToken, lat, lng })
        });
        setCheckInMsg(res.message);
        toast({ message: res.message, tone: "success" });
        if (selectedEventId) void loadEventPassAndAttendance(selectedEventId);
      } catch (error) {
        const msg = error instanceof ApiError ? error.message : "Self check-in failed.";
        setErr(msg);
        toast({ message: msg, tone: "error" });
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => submitWithCoords(pos.coords.latitude, pos.coords.longitude),
        () => submitWithCoords(undefined, undefined),
        { timeout: 4000 }
      );
    } else {
      await submitWithCoords(undefined, undefined);
    }
  };

  const handleGeofenceCheckIn = () => {
    if (!selectedEventId || !selectedEvent || isEventEnded(selectedEvent)) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast({ message: "GPS unavailable. Show your Single-Use QR Pass to the coordinator.", tone: "warning" });
      return;
    }
    setGeoPinging(true);
    setGeoMessage("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const accuracy = Math.round(pos.coords.accuracy || 0);
        if (accuracy > 150) {
          setGeoPinging(false);
          const msg = `GPS accuracy is ±${accuracy}m (>150m). Move outdoors or use your Single-Use QR Pass.`;
          setGeoMessage(msg);
          toast({ message: msg, tone: "warning" });
          return;
        }
        try {
          const res = await apiFetch<{ action: string; message: string; distance_m: number }>(
            "/attendance/geofence-ping",
            {
              method: "POST",
              body: JSON.stringify({
                event_id: selectedEventId,
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracy_m: accuracy
              })
            }
          );
          setGeoMessage(`${res.message} (Accuracy ±${accuracy}m)`);
          toast({
            message: res.message,
            tone: res.action === "checkin" || res.action === "checkout" ? "success" : "info"
          });
          await loadEventPassAndAttendance(selectedEventId);
        } catch (error) {
          const msg = error instanceof ApiError ? error.message : "Geofence check-in failed.";
          setGeoMessage(msg);
          toast({ message: msg, tone: "error" });
        } finally {
          setGeoPinging(false);
        }
      },
      () => {
        setGeoPinging(false);
        const msg = "GPS permission denied. Show your Single-Use QR Pass below to the coordinator.";
        setGeoMessage(msg);
        toast({ message: msg, tone: "warning" });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCopyToken = async (tokenValue: string, label: string) => {
    try {
      await navigator.clipboard.writeText(tokenValue);
      toast({ message: `${label} copied to clipboard.`, tone: "success" });
    } catch {
      toast({ message: "Clipboard unavailable; copy manually from the code box.", tone: "warning" });
    }
  };

  const handleDownloadPng = (uri: string, filename: string) => {
    const link = document.createElement("a");
    link.href = uri;
    link.download = filename;
    link.click();
  };

  const eventOptions = useMemo(
    () =>
      confirmedApps.map((app) => ({
        value: app.event_id,
        label: `${app.event?.title || "Event"} (${app.event?.city || ""})`
      })),
    [confirmedApps]
  );

  const selectedEnded = isEventEnded(selectedEvent);
  const selectedInWindow = useMemo(() => {
    if (!selectedEvent || selectedEnded) return false;
    const startMs = new Date(selectedEvent.start_at).getTime();
    const endMs = new Date(selectedEvent.end_at).getTime();
    return Number.isFinite(startMs) && Number.isFinite(endMs) && nowTick >= startMs - 15 * 60 * 1000 && nowTick <= endMs;
  }, [selectedEvent, selectedEnded, nowTick]);

  const openAtt = scopedAttendance.find((a) => !a.check_out_at) || null;
  const latestAtt = scopedAttendance[0] || null;

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{t("pages.qrTitle")}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("pages.qrSubtitle")}
            </p>
          </div>
          {offlineCached && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
              <WifiOff className="h-3.5 w-3.5" /> Offline Mode (Cached {formatIndianDate(cachedAt)})
            </span>
          )}
        </div>

        {err && (
          <div role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            {err}
          </div>
        )}
        {checkInMsg && (
          <div role="status" className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            {checkInMsg}
          </div>
        )}

        {/* Single-Use Event Attendance Pass + TestSprite TC009 Compatibility */}
        {user?.role === "volunteer" && (
          <AnimatedCard className="glass-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-teal-800 dark:text-teal-300">
                  <QrCode className="h-4 w-4" />
                  <span>Single-Use Event Attendance Pass</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Generate a short-lived, single-use signed QR pass bound to a confirmed upcoming or ongoing event.
                </p>
              </div>
              {confirmedApps.length > 0 && (
                <div className="w-full min-w-0 sm:w-72">
                  <Select
                    items={eventOptions}
                    value={selectedEventId}
                    onValueChange={(val) => {
                      if (val !== null) handleSelectEvent(val);
                    }}
                  >
                    <SelectTrigger aria-label="Select confirmed event for attendance pass">
                      <SelectValue placeholder="Select confirmed event" />
                    </SelectTrigger>
                    <SelectContent>
                      {eventOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {confirmedApps.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
                You have no confirmed upcoming or ongoing event applications yet.{" "}
                <Link to="/nearby" className="font-semibold text-primary hover:underline">
                  Explore nearby opportunities
                </Link>{" "}
                to apply and unlock event attendance passes.
              </div>
            ) : loadingPass && !eventPass ? (
              <div className="mt-4 flex flex-col gap-4 sm:flex-row">
                <Skeleton className="h-44 w-44 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-64" />
                  <Skeleton className="h-9 w-40" />
                </div>
              </div>
            ) : passError ? (
              <div className="mt-4 space-y-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                <p>{passError}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadEventPassAndAttendance(selectedEventId)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Pass Generation
                </Button>
              </div>
            ) : eventPass && selectedEvent ? (
              <div className="mt-5 space-y-4">
                <div className="flex flex-col items-start gap-5 sm:flex-row">
                  <div className="shrink-0 rounded-xl border border-border bg-white p-2 shadow-inner">
                    <img
                      src={eventPass.qr_data_uri}
                      alt={`Attendance pass for ${eventPass.event_title}`}
                      className="h-44 w-44"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 title={eventPass.event_title} className="truncate text-base font-bold text-foreground">
                        {eventPass.event_title}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
                        <Clock className="h-3 w-3" />
                        Expires in {formatCountdown(eventPass.expires_at, nowTick)}
                      </span>
                    </div>

                    <div className="text-muted-foreground">
                      Event Schedule: {formatIndianTimeRange(selectedEvent.start_at, selectedEvent.end_at)}
                    </div>
                    <div className="text-muted-foreground">
                      Pass Valid: {formatRelativeIst(eventPass.expires_at)}
                    </div>

                    {latestAtt && (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="font-medium text-foreground">
                          {openAtt ? "Checked In" : `Logged ${latestAtt.duration_hours.toFixed(2)} hrs`}
                        </span>
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
                          {formatMethodLabel(latestAtt.method, latestAtt.checkout_method, latestAtt.approval_status)}
                        </span>
                        <StatusBadge value={latestAtt.approval_status} />
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          handleDownloadPng(
                            eventPass.qr_data_uri,
                            `sevaconnect-pass-${eventPass.event_id}.png`
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download Pass PNG
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void loadEventPassAndAttendance(selectedEventId)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Refresh Pass
                      </Button>
                      {selectedEnded ? (
                        <Button type="button" size="sm" disabled variant="secondary">
                          Event Ended
                        </Button>
                      ) : (
                        selectedInWindow && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={geoPinging}
                            onClick={handleGeofenceCheckIn}
                          >
                            <LocateFixed className="h-3.5 w-3.5" />
                            {openAtt ? "Geofence Check-Out" : "Geofence Check-In"}
                          </Button>
                        )
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowPassToken((v) => !v)}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Show Copyable Token
                        {showPassToken ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>

                    {geoMessage && (
                      <p className="rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-[11px] text-teal-900 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
                        {geoMessage}
                      </p>
                    )}
                  </div>
                </div>

                {showPassToken && (
                  <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Single-Use Attendance Pass Token
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCopyToken(eventPass.token, "Attendance pass token")}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Token
                      </Button>
                    </div>
                    <code className="block max-h-24 overflow-y-auto break-all rounded-lg bg-background p-2 font-mono text-[11px] text-foreground">
                      {eventPass.token}
                    </code>
                  </div>
                )}
              </div>
            ) : null}
          </AnimatedCard>
        )}

        {loadingQr && !qrData ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-2xl" />
            <Skeleton className="h-72 w-full rounded-2xl" />
          </div>
        ) : !qrData ? (
          <EmptyState
            title="Digital QR ID unavailable"
            description={err || "Your signed volunteer QR pass could not be loaded yet."}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Digital ID Card */}
            <AnimatedCard className="glass-card border-2 border-teal-700 p-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <img src="/logo.svg" alt="SevaConnect" className="h-10 w-10 rounded-lg" />
                  <div>
                    <div className="text-sm font-bold text-teal-700 dark:text-teal-400">SevaConnect Foundation</div>
                    <div className="text-[11px] uppercase tracking-wider text-slate-500">Official Volunteer ID</div>
                  </div>
                </div>
                <StatusBadge value={qrData.volunteer.status} />
              </div>

              <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
                <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-inner">
                  <img src={qrData.qr_data_uri} alt="Volunteer QR Code" className="h-44 w-44" />
                </div>

                <div className="min-w-0 flex-1 space-y-2 text-xs">
                  <div title={qrData.volunteer.full_name} className="truncate text-lg font-bold">
                    {qrData.volunteer.full_name}
                  </div>
                  <div className="text-slate-500">{qrData.volunteer.city || "India"} • {qrData.volunteer.phone}</div>
                  <div>
                    <span className="font-semibold">Skills:</span>{" "}
                    {(qrData.volunteer.skills || []).join(", ") || "General"}
                  </div>
                  <div>
                    <span className="font-semibold">Emergency Contact:</span>{" "}
                    {qrData.volunteer.emergency_contact?.name || "—"} ({qrData.volunteer.emergency_contact?.phone || "—"})
                  </div>
                  <div className="flex items-center gap-1.5 pt-1 text-teal-700 dark:text-teal-400">
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      QR v{qrData.qr_version} • Valid until {formatIndianDateTime(qrData.expires_at)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="no-print mt-5 flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <MotionButton
                  type="button"
                  onClick={() =>
                    handleDownloadPng(
                      qrData.qr_data_uri,
                      `sevaconnect-id-${qrData.volunteer.full_name.replace(/\s+/g, "-").toLowerCase()}.png`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <Download className="h-3.5 w-3.5" /> Download QR PNG
                </MotionButton>
                <MotionButton
                  type="button"
                  onClick={() => {
                    downloadAuthenticatedFile("/reports/volunteers/me/id-card.pdf", "volunteer-id-card.pdf")
                      .then(() => toast({ message: "Official ID card PDF downloaded.", tone: "success" }))
                      .catch((e) =>
                        toast({
                          message: e instanceof Error ? e.message : "Failed to download ID PDF.",
                          tone: "error"
                        })
                      );
                  }}
                  disabled={offlineCached}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 dark:border-teal-400 dark:text-teal-200 dark:hover:bg-teal-950/50"
                >
                  <Download className="h-3.5 w-3.5" /> Official ID Card PDF
                </MotionButton>
                <MotionButton
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Print ID Card
                </MotionButton>
                <MotionButton
                  type="button"
                  onClick={handleRotate}
                  disabled={offlineCached}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-700 dark:text-amber-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Rotate &amp; Revoke Old QR
                </MotionButton>
                <MotionButton
                  type="button"
                  onClick={() => setShowIdToken((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Show Copyable Token
                </MotionButton>
              </div>

              {showIdToken && (
                <div className="no-print mt-3 space-y-2 rounded-xl border border-border bg-muted/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Volunteer ID QR Token
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyToken(qrData.token, "Volunteer ID token")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy Token
                    </Button>
                  </div>
                  <code className="block max-h-24 overflow-y-auto break-all rounded-lg bg-background p-2 font-mono text-[11px] text-foreground">
                    {qrData.token}
                  </code>
                </div>
              )}
            </AnimatedCard>

            {/* Self Check-In via Event QR */}
            <AnimatedCard delay={0.06} className="glass-card space-y-4 p-6">
              <h2 className="text-base font-bold">Event Self Check-In / Check-Out</h2>
              <p className="text-xs text-slate-500">
                Scan the event venue&apos;s QR code during the active event window. If geofence enforcement is enabled,
                your browser GPS location is verified automatically.
              </p>
              <QrScannerBox title="Scan Event Check-In QR" onScan={handleSelfCheckIn} />
            </AnimatedCard>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
