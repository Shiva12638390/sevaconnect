import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  Navigation,
  QrCode,
  Radio,
  ShieldCheck,
  Users
} from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { EventChatPanel } from "../../components/chat/EventChatPanel";
import { EventFeedbackPanel } from "../../components/events/EventFeedbackPanel";
import { buildDirectionsUrl, NearbyMap } from "../../components/map/NearbyMap";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { CauseBadge } from "../../components/shared/CauseBadge";
import { ConfirmDialog } from "../../components/shared/ConfirmDialog";
import { EmptyState } from "../../components/shared/EmptyState";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  formatIndianDateTime,
  formatIndianNumber,
  formatIndianTimeRange,
  formatRelativeIst
} from "../../lib/formatters";
import { haversineDistanceKm } from "../../lib/locationSearch";
import { sanitizeText } from "../../lib/schemas";
import { ApplicationItem, EventItem, ShiftItem } from "../../types";

interface AttendanceRecord {
  id: string;
  event_id: string;
  check_in_at: string;
  check_out_at: string | null;
  duration_hours: number;
  method: string;
  checkout_method?: string | null;
  approval_status: string;
  notes?: string;
}

interface GeofencePingResult {
  action: "checkin" | "checkout" | "inside" | "outside";
  distance_m: number;
  radius_m: number;
  geofence_radius_m: number;
  attendance?: AttendanceRecord;
  message: string;
}

function isEventEnded(ev: EventItem): boolean {
  if (ev.status === "completed" || ev.status === "cancelled") return true;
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

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [myApp, setMyApp] = useState<ApplicationItem | null>(null);
  const [eventAttendance, setEventAttendance] = useState<AttendanceRecord[]>([]);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false);
  const [shiftingId, setShiftingId] = useState<string | null>(null);

  // Geofence tracking state
  const [geoWatching, setGeoWatching] = useState(false);
  const [geoPinging, setGeoPinging] = useState(false);
  const [geoAccuracyM, setGeoAccuracyM] = useState<number | null>(null);
  const [geoDistanceM, setGeoDistanceM] = useState<number | null>(null);
  const [geoStatusText, setGeoStatusText] = useState("");
  const [geoDenied, setGeoDenied] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const reqSeqRef = useRef(0);
  const lastPingAtRef = useRef(0);

  const stopWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGeoWatching(false);
  }, []);

  const loadAll = useCallback(async () => {
    if (!id) return;
    const seq = ++reqSeqRef.current;
    setLoading(true);
    try {
      const [ev, sh] = await Promise.all([
        apiFetch<EventItem>(`/events/${id}`),
        apiFetch<{ items: ShiftItem[] }>(`/events/${id}/shifts`)
      ]);
      if (seq !== reqSeqRef.current) return;
      setEvent(ev);
      setShifts(sh.items);

      if (user?.role === "volunteer") {
        const [myApps, myAtt] = await Promise.all([
          apiFetch<{ items: ApplicationItem[] }>("/applications/me"),
          apiFetch<{ items: AttendanceRecord[] }>(`/attendance/me?event_id=${encodeURIComponent(id)}`)
        ]);
        if (seq !== reqSeqRef.current) return;
        const found = myApps.items.find((a) => a.event_id === id && a.status !== "withdrawn") || null;
        setMyApp(found);
        setEventAttendance(myAtt.items.filter((att) => att.event_id === id));
      } else {
        setMyApp(null);
        setEventAttendance([]);
      }
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      const msg = err instanceof ApiError ? err.message : "Unable to load event.";
      setError(msg);
      toast({ message: msg, tone: "error" });
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  }, [id, user?.id, user?.role, toast]);

  // Reset stale event/attendance/geofence state strictly whenever switching event ID
  useEffect(() => {
    stopWatch();
    setEvent(null);
    setShifts([]);
    setMyApp(null);
    setEventAttendance([]);
    setGeoAccuracyM(null);
    setGeoDistanceM(null);
    setGeoStatusText("");
    setGeoDenied(false);
    setError("");
    setMessage("");
    void loadAll();
    return () => {
      stopWatch();
    };
  }, [id, user?.id, loadAll, stopWatch]);

  const sendGeofencePing = useCallback(
    async (lat: number, lng: number, accuracyM: number, manualTrigger: boolean) => {
      if (!id || !event) return;
      setGeoAccuracyM(Math.round(accuracyM));
      if (event.lat !== null && event.lng !== null) {
        const localMeters = Math.round(haversineDistanceKm(lat, lng, event.lat, event.lng) * 1000);
        setGeoDistanceM(localMeters);
      }

      if (accuracyM > 150) {
        setGeoStatusText(
          `GPS accuracy is ±${Math.round(accuracyM)}m (>150m threshold). Move outdoors or use QR / Manual check-in.`
        );
        if (manualTrigger) {
          toast({
            message: `GPS accuracy too low (±${Math.round(accuracyM)}m). Move outdoors or scan QR.`,
            tone: "warning"
          });
        }
        return;
      }

      const nowMs = Date.now();
      if (!manualTrigger && nowMs - lastPingAtRef.current < 15000) return;
      lastPingAtRef.current = nowMs;

      setGeoPinging(true);
      try {
        const res = await apiFetch<GeofencePingResult>("/attendance/geofence-ping", {
          method: "POST",
          body: JSON.stringify({
            event_id: id,
            lat,
            lng,
            accuracy_m: Math.round(accuracyM)
          })
        });
        setGeoDistanceM(res.distance_m);
        setGeoStatusText(res.message);
        if (res.action === "checkin" || res.action === "checkout") {
          toast({ message: res.message, tone: "success" });
          await loadAll();
        } else if (manualTrigger) {
          toast({ message: res.message, tone: res.action === "inside" ? "info" : "warning" });
        }
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : "Geofence ping failed.";
        setGeoStatusText(msg);
        if (manualTrigger) {
          toast({ message: msg, tone: "error" });
        }
      } finally {
        setGeoPinging(false);
      }
    },
    [id, event, loadAll, toast]
  );

  const handleManualGeofencePing = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoDenied(true);
      toast({ message: "Geolocation is unavailable in this browser. Use QR Check-In instead.", tone: "warning" });
      return;
    }
    setGeoDenied(false);
    setGeoPinging(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void sendGeofencePing(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy || 0, true);
      },
      () => {
        setGeoPinging(false);
        setGeoDenied(true);
        setGeoStatusText("Location permission denied. Enable GPS in browser settings or use QR Check-In.");
        toast({ message: "Location permission denied. Use QR Pass or Coordinator Roll Call.", tone: "warning" });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  };

  const handleToggleGeoWatch = () => {
    if (geoWatching) {
      stopWatch();
      setGeoStatusText("Auto geofence monitoring paused.");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoDenied(true);
      toast({ message: "Geolocation is unavailable in this browser.", tone: "warning" });
      return;
    }
    setGeoDenied(false);
    setGeoWatching(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        void sendGeofencePing(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy || 0, false);
      },
      () => {
        stopWatch();
        setGeoDenied(true);
        setGeoStatusText("GPS watch stopped due to denied or unavailable location.");
        toast({ message: "GPS access denied or unavailable. Use QR fallback.", tone: "warning" });
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  };

  const handleApply = async () => {
    if (!id || !event || isEventEnded(event)) return;
    setError("");
    setMessage("");
    const cleanedNote = sanitizeText(note);
    if (cleanedNote.length > 300) {
      toast({ message: "Application note must be 300 characters or fewer.", tone: "error" });
      return;
    }
    setApplying(true);
    try {
      const res = await apiFetch<ApplicationItem>(`/events/${id}/apply`, {
        method: "POST",
        body: JSON.stringify({ note: cleanedNote })
      });
      setMyApp(res);
      setNote("");
      const okMsg = "Application submitted! An Admin or Coordinator will review it shortly.";
      setMessage(okMsg);
      toast({ message: okMsg, tone: "success" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not submit application.";
      setError(msg);
      toast({ message: msg, tone: "error" });
    } finally {
      setApplying(false);
    }
  };

  const handleWithdraw = async () => {
    if (!myApp) return;
    setError("");
    setMessage("");
    setWithdrawing(true);
    try {
      await apiFetch(`/applications/${myApp.id}`, { method: "DELETE" });
      setMyApp(null);
      setConfirmWithdrawOpen(false);
      setMessage("Application withdrawn.");
      toast({ message: "Application withdrawn.", tone: "info" });
      await loadAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to withdraw.";
      setError(msg);
      toast({ message: msg, tone: "error" });
    } finally {
      setWithdrawing(false);
    }
  };

  const handleShiftToggle = async (shift: ShiftItem) => {
    if (!event || isEventEnded(event) || shift.status === "closed") return;
    setError("");
    setMessage("");
    setShiftingId(shift.id);
    try {
      const method = shift.is_signed_up ? "DELETE" : "POST";
      await apiFetch(`/shifts/${shift.id}/signup`, { method });
      const okMsg = shift.is_signed_up ? "Removed from shift." : `Signed up for '${shift.title}'.`;
      setMessage(okMsg);
      toast({ message: okMsg, tone: "success" });
      await loadAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Shift action failed.";
      setError(msg);
      toast({ message: msg, tone: "error" });
    } finally {
      setShiftingId(null);
    }
  };

  if (loading && !event) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  if (!event) {
    return (
      <EmptyState
        icon={<AlertTriangle className="h-5 w-5 text-rose-600" />}
        title="Unable to load event"
        description={error || "The requested event could not be found."}
        action={
          <Link
            to="/events"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Events
          </Link>
        }
      />
    );
  }

  const locationSummary = `${event.address}, ${event.city}${event.pincode ? ` (${event.pincode})` : ""}`;
  const ended = isEventEnded(event);
  const nowMs = Date.now();
  const startMs = new Date(event.start_at).getTime();
  const endMs = new Date(event.end_at).getTime();
  const inCheckinWindow =
    !ended &&
    (event.status === "open" || event.status === "full") &&
    Number.isFinite(startMs) &&
    Number.isFinite(endMs) &&
    nowMs >= startMs - 15 * 60 * 1000 &&
    nowMs <= endMs;
  const openAtt = eventAttendance.find((a) => !a.check_out_at) || null;
  const latestAtt = eventAttendance[0] || null;

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/events"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Volunteer Opportunities
          </Link>
        </div>

        {/* Hero Summary Card */}
        <Card className="glass-card overflow-hidden">
          <CardContent className="p-5 sm:p-6">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <CauseBadge cause={event.cause} />
                  {ended ? (
                    <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Event Ended
                    </span>
                  ) : (
                    <StatusBadge value={event.status} />
                  )}
                  {event.verified_ngo !== false && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Verified NGO
                    </span>
                  )}
                </div>

                <h1
                  title={event.title}
                  className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [overflow-wrap:anywhere] dark:text-slate-100"
                >
                  {event.title}
                </h1>

                <div className="flex min-w-0 flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <span
                    title={locationSummary}
                    className="inline-flex min-w-0 max-w-full items-center gap-1.5 [overflow-wrap:anywhere]"
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                    <span className="truncate">{locationSummary}</span>
                  </span>
                  <span
                    title={formatRelativeIst(event.start_at)}
                    className="inline-flex shrink-0 items-center gap-1.5"
                  >
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {formatIndianTimeRange(event.start_at, event.end_at)}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <Users className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                    {formatIndianNumber(event.open_spots)} / {formatIndianNumber(event.volunteers_needed)} spots open
                  </span>
                </div>
              </div>

              {event.lat !== null && event.lng !== null && (
                <a
                  href={buildDirectionsUrl(event.lat, event.lng)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Navigation className="h-3.5 w-3.5" /> {t("nearby.getDirections")}
                </a>
              )}
            </div>

            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere] dark:text-slate-300">
              {event.description}
            </p>

            {event.required_skills.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {event.required_skills.map((s) => (
                  <span
                    key={s}
                    className="max-w-full truncate rounded-full bg-teal-50 px-3 py-1 text-xs font-medium capitalize text-teal-800 dark:bg-teal-900/40 dark:text-teal-300"
                  >
                    {s.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 flex min-w-0 items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{error}</span>
              </div>
            )}
            {message && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 [overflow-wrap:anywhere] dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              >
                {message}
              </div>
            )}

            {user?.role === "volunteer" && (
              <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
                {myApp ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium text-slate-700 dark:text-slate-200">Application Status:</span>
                      <StatusBadge value={myApp.status} />
                    </div>
                    {ended ? (
                      <Button type="button" variant="secondary" size="sm" disabled>
                        Event Ended
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                        onClick={() => setConfirmWithdrawOpen(true)}
                      >
                        {t("events.withdraw")}
                      </Button>
                    )}
                  </div>
                ) : ended ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Registration is closed because this event has ended or was cancelled.
                    </span>
                    <Button type="button" disabled variant="secondary">
                      Event Ended
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                      <Input
                        value={note}
                        maxLength={300}
                        onChange={(e) => setNote(e.target.value.slice(0, 300))}
                        placeholder="Optional note about your skills or availability..."
                        className="min-w-0 flex-1"
                      />
                      <Button
                        type="button"
                        onClick={handleApply}
                        loading={applying}
                        disabled={event.status !== "open"}
                        className="shrink-0"
                      >
                        {event.status === "full" ? "Event Full" : t("events.apply")}
                      </Button>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Optional application note</span>
                      <span className="tabular-nums">{note.length} / 300</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Geofence Auto Check-In / Check-Out & Strict Window Attendance Card */}
        {user?.role === "volunteer" && myApp?.status === "approved" && (
          <Card className="glass-card overflow-hidden">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <LocateFixed className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  Venue Geofence Check-In &amp; Attendance
                </CardTitle>
                {ended ? (
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    Event Ended
                  </span>
                ) : inCheckinWindow ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                    Check-In Window Active
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                    Window Not Open Yet
                  </span>
                )}
              </div>
              <CardDescription>
                Allowed geofence radius: {event.geofence_radius_m || 100} m · Active from 15 min before start until event end (IST).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {latestAtt && (
                <div className="rounded-xl border border-border bg-background/60 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>
                        {openAtt ? "Active Check-In Session" : "Attendance Logged"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
                        {formatMethodLabel(latestAtt.method, latestAtt.checkout_method, latestAtt.approval_status)}
                      </span>
                      <StatusBadge value={latestAtt.approval_status} />
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                    <span>In: {formatIndianDateTime(latestAtt.check_in_at)}</span>
                    {latestAtt.check_out_at && (
                      <span>Out: {formatIndianDateTime(latestAtt.check_out_at)}</span>
                    )}
                    {latestAtt.duration_hours > 0 && (
                      <span className="font-semibold text-foreground">
                        {latestAtt.duration_hours.toFixed(2)} hrs
                      </span>
                    )}
                  </div>
                </div>
              )}

              {ended ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                  <span>Check-in and check-out controls are disabled because this event has ended.</span>
                  <Button type="button" size="sm" disabled variant="secondary">
                    Event Ended
                  </Button>
                </div>
              ) : !inCheckinWindow ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  Check-in opens 15 minutes before the scheduled start ({formatRelativeIst(event.start_at)}).
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      loading={geoPinging}
                      onClick={handleManualGeofencePing}
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                      {openAtt ? "Ping Geofence (Check-Out)" : "Geofence Auto Check-In"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={geoWatching ? "destructive" : "outline"}
                      onClick={handleToggleGeoWatch}
                    >
                      <Radio className="h-3.5 w-3.5" />
                      {geoWatching ? "Stop Auto Watch" : "Watch Position"}
                    </Button>
                    <Link
                      to={`/my-qr?eventId=${event.id}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-teal-600/40 bg-card px-3 text-xs font-semibold text-teal-800 hover:bg-teal-50 dark:text-teal-200 dark:hover:bg-teal-950/50"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Single-Use QR Pass
                    </Link>
                  </div>

                  {(geoAccuracyM !== null || geoDistanceM !== null) && (
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      {geoDistanceM !== null && (
                        <span>
                          Distance to venue:{" "}
                          <strong className="text-foreground">{formatIndianNumber(geoDistanceM)} m</strong>{" "}
                          (allowed {event.geofence_radius_m || 100} m)
                        </span>
                      )}
                      {geoAccuracyM !== null && (
                        <span>
                          GPS accuracy:{" "}
                          <strong
                            className={
                              geoAccuracyM > 150 ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-300"
                            }
                          >
                            ±{geoAccuracyM} m
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                  {geoStatusText && (
                    <div
                      className={`rounded-xl border p-3 text-xs ${
                        geoDenied || (geoAccuracyM !== null && geoAccuracyM > 150)
                          ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100"
                          : "border-teal-200 bg-teal-50/70 text-teal-950 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-100"
                      }`}
                    >
                      <p className="[overflow-wrap:anywhere]">{geoStatusText}</p>
                      {(geoDenied || (geoAccuracyM !== null && geoAccuracyM > 150)) && (
                        <p className="mt-1 font-medium">
                          Fallback: Open{" "}
                          <Link to={`/my-qr?eventId=${event.id}`} className="underline">
                            My QR Pass
                          </Link>{" "}
                          for coordinator QR scan or request manual roll-call check-in at the desk.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Shifts Section */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              {t("events.shiftsTitle")}
            </CardTitle>
            {user?.role === "volunteer" && myApp?.status !== "approved" && (
              <CardDescription className="text-amber-700 [overflow-wrap:anywhere] dark:text-amber-300">
                {t("events.shiftApprovedHint")}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            {shifts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No time shifts have been published for this event yet.
              </p>
            ) : (
              <StaggerList className="grid min-w-0 gap-3 sm:grid-cols-2">
                {shifts.map((sh) => (
                  <StaggerItem key={sh.id} className="min-w-0">
                    <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div
                            title={sh.title}
                            className="min-w-0 flex-1 text-sm font-semibold text-slate-900 line-clamp-2 [overflow-wrap:anywhere] dark:text-slate-100"
                          >
                            {sh.title}
                          </div>
                          <span className="shrink-0 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-200">
                            {formatIndianNumber(sh.assigned_count)}/{formatIndianNumber(sh.capacity)} filled
                          </span>
                        </div>
                        <div className="mt-1.5 text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                          {formatIndianTimeRange(sh.start_at, sh.end_at)}
                        </div>
                        {sh.description && (
                          <p className="mt-2 text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                            {sh.description}
                          </p>
                        )}
                      </div>
                      {user?.role === "volunteer" && (
                        <div className="mt-3 pt-2">
                          {ended || sh.status === "closed" ? (
                            <Button type="button" size="sm" disabled variant="secondary">
                              Event Ended
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant={sh.is_signed_up ? "outline" : "default"}
                              loading={shiftingId === sh.id}
                              disabled={myApp?.status !== "approved" || (!sh.is_signed_up && sh.open_spots <= 0)}
                              onClick={() => handleShiftToggle(sh)}
                              className={
                                sh.is_signed_up
                                  ? "border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                                  : undefined
                              }
                            >
                              {sh.is_signed_up ? t("events.leaveShift") : t("events.signUpShift")}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </StaggerItem>
                ))}
              </StaggerList>
            )}
          </CardContent>
        </Card>

        {event.lat !== null && event.lng !== null && (
          <Card className="overflow-hidden p-4">
            <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Event Location Map</h2>
            <NearbyMap
              origin={{ lat: event.lat, lng: event.lng, label: event.title }}
              radiusKm={2}
              events={[event]}
              heightClass="h-64"
            />
          </Card>
        )}

        <EventFeedbackPanel
          eventId={event.id}
          canVolunteerRate={user?.role === "volunteer" && (myApp?.status === "approved" || event.status === "completed")}
        />

        <EventChatPanel eventId={event.id} />

        <ConfirmDialog
          open={confirmWithdrawOpen}
          title="Withdraw application?"
          description={`Are you sure you want to withdraw your application from "${event.title}"? You may lose any assigned shift spots.`}
          confirmLabel={t("events.withdraw")}
          destructive
          loading={withdrawing}
          onConfirm={handleWithdraw}
          onCancel={() => setConfirmWithdrawOpen(false)}
        />
      </div>
    </PageTransition>
  );
}
