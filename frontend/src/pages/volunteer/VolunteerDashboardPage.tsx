import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  BellRing,
  Calendar,
  Clock,
  Compass,
  LocateFixed,
  MapPin,
  Navigation,
  QrCode,
  ShieldCheck
} from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { buildDirectionsUrl } from "../../components/map/NearbyMap";
import {
  AnimatedCard,
  MotionButton,
  PageTransition,
  StaggerItem,
  StaggerList
} from "../../components/motion/MotionPrimitives";
import { CauseBadge } from "../../components/shared/CauseBadge";
import { EmptyState } from "../../components/shared/EmptyState";
import { StatCard } from "../../components/shared/StatCard";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import {
  formatCountLabel,
  formatDistanceKm,
  formatEstimatedEta,
  formatIndianTimeRange,
  formatRelativeIst,
  pluralize
} from "../../lib/formatters";
import { subscribeToNearbyPush } from "../../lib/push";
import { ApplicationItem, EventItem, ShiftItem } from "../../types";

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

export function VolunteerDashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();

  const [nearby, setNearby] = useState<EventItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [pushMsg, setPushMsg] = useState("");
  const [pushSubscribed, setPushSubscribed] = useState(
    () => localStorage.getItem("sevaconnect_push_subscribed") === "true"
  );
  const [geoPingingId, setGeoPingingId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoadingData(true);
      try {
        const query =
          user?.lat && user?.lng
            ? `/events/nearby?lat=${user.lat}&lng=${user.lng}&radius_km=${user.alert_radius_km || 25}`
            : `/events/nearby?city=${encodeURIComponent(user?.city || "New Delhi")}&radius_km=25`;
        const [nearRes, shiftRes, appRes] = await Promise.all([
          apiFetch<{ items: EventItem[] }>(query),
          apiFetch<{ items: ShiftItem[] }>("/shifts/calendar?upcoming_only=true"),
          apiFetch<{ items: ApplicationItem[] }>("/applications/me")
        ]);
        setNearby(nearRes.items.filter((ev) => !isEventEnded(ev)).slice(0, 4));
        setShifts(shiftRes.items.filter((sh) => !isShiftEnded(sh)));
        setApps(appRes.items);
      } catch {
        // Handled cleanly via empty state
      } finally {
        setLoadingData(false);
      }
    };
    load();
  }, [user?.id, user?.lat, user?.lng, user?.city, user?.alert_radius_km]);

  const ongoingApprovedEvent = useMemo(() => {
    const now = Date.now();
    for (const app of apps) {
      if (app.status !== "approved" || !app.event || isEventEnded(app.event)) continue;
      const startMs = new Date(app.event.start_at).getTime();
      const endMs = new Date(app.event.end_at).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && now >= startMs - 15 * 60 * 1000 && now <= endMs) {
        return app.event;
      }
    }
    return null;
  }, [apps]);

  const handleEnablePush = async () => {
    const res = await subscribeToNearbyPush();
    setPushMsg(res.message);
    toast({ message: res.message, tone: res.ok ? "success" : "warning" });
    if (res.ok) setPushSubscribed(true);
  };

  const handleQuickGeofencePing = (ev: EventItem) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast({ message: "GPS unavailable. Open My QR Pass to check in.", tone: "warning" });
      return;
    }
    setGeoPingingId(ev.id);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const accuracy = Math.round(pos.coords.accuracy || 0);
        if (accuracy > 150) {
          setGeoPingingId(null);
          toast({
            message: `GPS accuracy is ±${accuracy}m (>150m). Move outdoors or use QR Pass.`,
            tone: "warning"
          });
          return;
        }
        try {
          const res = await apiFetch<{ action: string; message: string }>("/attendance/geofence-ping", {
            method: "POST",
            body: JSON.stringify({
              event_id: ev.id,
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy_m: accuracy
            })
          });
          toast({
            message: res.message,
            tone: res.action === "checkin" || res.action === "checkout" ? "success" : "info"
          });
        } catch (err) {
          toast({
            message: err instanceof ApiError ? err.message : "Geofence ping failed.",
            tone: "error"
          });
        } finally {
          setGeoPingingId(null);
        }
      },
      () => {
        setGeoPingingId(null);
        toast({ message: "GPS permission denied. Use My QR Pass instead.", tone: "warning" });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        {/* Welcome Header */}
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
              Volunteer Hub
            </div>
            <h1
              title={`Welcome, ${user?.full_name || ""}`}
              className="mt-0.5 text-2xl font-extrabold tracking-tight line-clamp-2 [overflow-wrap:anywhere] sm:text-3xl"
            >
              Welcome, {user?.full_name}
            </h1>
            <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span title={user?.city || "Location unset"} className="truncate">
                  {user?.city || "Location unset"}
                </span>
              </span>
              <span aria-hidden="true">•</span>
              <span>Onboarding:</span>
              <StatusBadge value={user?.status || "pending"} />
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              to="/my-qr"
              className="btn-tactile inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border border-primary/40 bg-card px-4 py-2 text-xs font-semibold text-primary hover:bg-secondary/60"
            >
              <QrCode className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>My QR / ID Card</span>
            </Link>
            <MotionButton
              onClick={handleEnablePush}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                pushSubscribed
                  ? "border border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "bg-primary text-primary-foreground hover:opacity-95"
              }`}
            >
              <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{pushSubscribed ? t("dashboard.pushEnabled") : t("dashboard.enablePush")}</span>
            </MotionButton>
          </div>
        </div>

        {pushMsg && (
          <div
            aria-live="polite"
            className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-900 [overflow-wrap:anywhere] dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200"
          >
            {pushMsg}
          </div>
        )}

        {ongoingApprovedEvent && (
          <Card className="glass-card border-teal-500/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  <LocateFixed className="h-3.5 w-3.5" />
                  <span>Active Event Window Now</span>
                </div>
                <div title={ongoingApprovedEvent.title} className="truncate text-sm font-bold text-foreground">
                  {ongoingApprovedEvent.title}
                </div>
                <div className="text-xs text-muted-foreground">
                  {formatIndianTimeRange(ongoingApprovedEvent.start_at, ongoingApprovedEvent.end_at)}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  loading={geoPingingId === ongoingApprovedEvent.id}
                  onClick={() => handleQuickGeofencePing(ongoingApprovedEvent)}
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  Geofence Check-In
                </Button>
                <Link
                  to={`/my-qr?eventId=${ongoingApprovedEvent.id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  QR Pass
                </Link>
              </div>
            </div>
          </Card>
        )}

        {/* KPI Strip */}
        <div className="grid min-w-0 gap-4 sm:grid-cols-3">
          <StatCard
            label="Verified Hours"
            value={user?.total_verified_hours ?? 0}
            decimals={1}
            suffix=" hrs"
            hint={formatCountLabel(user?.events_completed ?? 0, "event completed", "events completed")}
            icon={<Clock className="h-4 w-4 text-primary" aria-hidden="true" />}
            tone="teal"
          />
          <StatCard
            label="Upcoming Shifts"
            value={shifts.length}
            hint="Conflict-checked schedule"
            icon={<Calendar className="h-4 w-4 text-accent" aria-hidden="true" />}
            tone="ember"
            delay={0.05}
          />
          <AnimatedCard
            delay={0.1}
            className="min-w-0 overflow-hidden rounded-2xl border border-emerald-500/35 bg-card p-4 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
              <span className="truncate">Background Verification</span>
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <StatusBadge value={user?.background_check_status || "pending"} />
            </div>
            <div className="mt-1.5 truncate text-[11px] text-muted-foreground">
              Alert radius: {user?.alert_radius_km ?? 25} km
            </div>
          </AnimatedCard>
        </div>

        {/* Events Near Me Widget */}
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 pb-4">
            <CardTitle className="flex min-w-0 items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate">{t("dashboard.eventsNearMe")}</span>
            </CardTitle>
            <Link to="/nearby" className="shrink-0 text-xs font-semibold text-primary hover:underline">
              {t("dashboard.viewAllNearby")} →
            </Link>
          </CardHeader>
          <CardContent className="pt-0">
            {loadingData ? (
              <div className="grid gap-3 md:grid-cols-2">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : nearby.length === 0 ? (
              <EmptyState
                icon={<Compass className="h-5 w-5" />}
                title="No nearby events within your alert radius"
                description="Open the neighborhood map to adjust your city, pincode, or radius filter."
                action={
                  <Link
                    to="/nearby"
                    className="btn-tactile inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground"
                  >
                    Explore Nearby Map
                  </Link>
                }
              />
            ) : (
              <StaggerList className="grid min-w-0 gap-3 md:grid-cols-2">
                {nearby.map((ev) => (
                  <StaggerItem key={ev.id}>
                    <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-border bg-background/50 p-4 transition-colors hover:border-primary/40">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <CauseBadge cause={ev.cause} size="sm" />
                          {typeof ev.distance_km === "number" && (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-secondary px-2.5 py-0.5 font-mono text-[11px] font-semibold text-secondary-foreground">
                              {formatDistanceKm(ev.distance_km)} · {formatEstimatedEta(ev.distance_km)}
                            </span>
                          )}
                        </div>
                        <Link
                          to={`/events/${ev.id}`}
                          title={ev.title}
                          className="mt-2.5 block truncate font-bold leading-snug text-foreground hover:text-primary"
                        >
                          {ev.title}
                        </Link>
                        <div title={formatIndianTimeRange(ev.start_at, ev.end_at)} className="mt-1 truncate text-xs text-muted-foreground">
                          {ev.city} • {formatRelativeIst(ev.start_at)}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                        <span className="min-w-0 flex-1 text-xs font-medium text-muted-foreground [overflow-wrap:anywhere]">
                          <strong className="text-foreground">{ev.open_spots}</strong> {pluralize(ev.open_spots, "spot")} left
                        </span>
                        <div className="flex shrink-0 flex-wrap gap-2">
                          {ev.lat !== null && ev.lng !== null && (
                            <a
                              href={buildDirectionsUrl(ev.lat, ev.lng)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium hover:bg-muted"
                            >
                              <Navigation className="h-3 w-3" aria-hidden="true" />
                              <span>Directions</span>
                            </a>
                          )}
                          <Link
                            to={`/events/${ev.id}`}
                            className="inline-flex min-h-[34px] shrink-0 items-center rounded-full bg-primary px-3.5 py-1 text-xs font-semibold text-primary-foreground hover:opacity-95"
                          >
                            View
                          </Link>
                        </div>
                      </div>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerList>
            )}
          </CardContent>
        </Card>

        {/* Shifts & Applications */}
        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 pb-4">
              <CardTitle className="flex min-w-0 items-center gap-2">
                <Calendar className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate">{t("dashboard.myUpcomingShifts")}</span>
              </CardTitle>
              <Link to="/shifts" className="shrink-0 text-xs font-semibold text-primary hover:underline">
                Schedule →
              </Link>
            </CardHeader>
            <CardContent className="pt-0">
              {loadingData ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : shifts.length === 0 ? (
                <EmptyState
                  title="No shifts booked yet"
                  description="Once an event application is approved, pick a shift slot without time overlaps."
                  action={
                    <Link
                      to="/events"
                      className="btn-tactile inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold hover:bg-muted"
                    >
                      Browse Events
                    </Link>
                  }
                />
              ) : (
                <div className="min-w-0 space-y-2.5">
                  {shifts.slice(0, 4).map((sh) => (
                    <div
                      key={sh.id}
                      className="min-w-0 overflow-hidden rounded-xl border border-border bg-background/50 p-3 text-xs"
                    >
                      <div title={sh.title} className="truncate font-semibold">
                        {sh.title}
                      </div>
                      <div title={sh.event?.title || ""} className="mt-0.5 truncate text-muted-foreground">
                        {sh.event?.title}
                      </div>
                      <div title={formatIndianTimeRange(sh.start_at, sh.end_at)} className="mt-1.5 flex items-center gap-1.5 font-medium text-primary">
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{formatRelativeIst(sh.start_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle>{t("dashboard.myApplications")}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {loadingData ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : apps.length === 0 ? (
                <EmptyState
                  title="No event applications yet"
                  description="Apply to an open community drive to unlock shifts and check-in passes."
                />
              ) : (
                <div className="min-w-0 space-y-2.5">
                  {apps.slice(0, 5).map((app) => (
                    <div
                      key={app.id}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border bg-background/50 p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/events/${app.event_id}`}
                          title={app.event?.title || "Event"}
                          className="block truncate font-semibold [overflow-wrap:anywhere] hover:text-primary hover:underline"
                        >
                          {app.event?.title || "Event"}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-muted-foreground">
                          {app.event?.cause && <CauseBadge cause={app.event.cause} size="sm" />}
                          {app.event?.city && <span className="truncate">{app.event.city}</span>}
                        </div>
                      </div>
                      <StatusBadge value={app.status} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </PageTransition>
  );
}
