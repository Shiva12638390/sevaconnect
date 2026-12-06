import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { BellRing, Calendar, Clock, MapPin, Navigation, QrCode } from "lucide-react";
import { apiFetch } from "../../api/client";
import { buildDirectionsUrl } from "../../components/map/NearbyMap";
import { AnimatedCard, AnimatedCounter, MotionButton } from "../../components/motion/MotionPrimitives";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianDate, formatIndianDateTime } from "../../lib/formatters";
import { subscribeToNearbyPush } from "../../lib/push";
import { ApplicationItem, EventItem, ShiftItem } from "../../types";

export function VolunteerDashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const [nearby, setNearby] = useState<EventItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [pushMsg, setPushMsg] = useState("");
  const [pushSubscribed, setPushSubscribed] = useState(
    () => localStorage.getItem("sevaconnect_push_subscribed") === "true"
  );

  useEffect(() => {
    const load = async () => {
      try {
        const query =
          user?.lat && user?.lng
            ? `/events/nearby?lat=${user.lat}&lng=${user.lng}&radius_km=${user.alert_radius_km || 25}`
            : `/events/nearby?city=${encodeURIComponent(user?.city || "New Delhi")}&radius_km=25`;
        const [nearRes, shiftRes, appRes] = await Promise.all([
          apiFetch<{ items: EventItem[] }>(query),
          apiFetch<{ items: ShiftItem[] }>("/shifts/calendar"),
          apiFetch<{ items: ApplicationItem[] }>("/applications/me")
        ]);
        setNearby(nearRes.items.slice(0, 4));
        setShifts(shiftRes.items);
        setApps(appRes.items);
      } catch {
        // Handled cleanly
      }
    };
    load();
  }, [user?.id, user?.lat, user?.lng, user?.city]);

  const handleEnablePush = async () => {
    const res = await subscribeToNearbyPush();
    setPushMsg(res.message);
    if (res.ok) setPushSubscribed(true);
  };

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1
            title={`Welcome, ${user?.full_name || ""}`}
            className="text-2xl font-bold line-clamp-2 [overflow-wrap:anywhere]"
          >
            Welcome, {user?.full_name}
          </h1>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
            <span title={user?.city || "Location unset"} className="min-w-0 max-w-full truncate">
              {user?.city || "Location unset"}
            </span>
            <span>• Status:</span>
            <StatusBadge value={user?.status || "pending"} />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            to="/my-qr"
            className="btn-tactile inline-flex shrink-0 items-center gap-2 rounded-xl border border-teal-700 px-4 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/50"
          >
            <QrCode className="h-4 w-4 text-ember-500" /> My QR / ID Card
          </Link>
          <MotionButton
            onClick={handleEnablePush}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              pushSubscribed
                ? "border border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                : "bg-teal-700 text-white hover:bg-teal-800"
            }`}
          >
            <BellRing className="h-4 w-4 shrink-0" />
            {pushSubscribed ? t("dashboard.pushEnabled") : t("dashboard.enablePush")}
          </MotionButton>
        </div>
      </div>

      {pushMsg && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-900 [overflow-wrap:anywhere] dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200">
          {pushMsg}
        </div>
      )}

      <div className="grid min-w-0 gap-4 sm:grid-cols-3">
        <AnimatedCard className="min-w-0 overflow-hidden rounded-2xl border border-border border-t-2 border-t-teal-600 bg-card p-4 shadow-sm">
          <div className="text-xs font-medium text-muted-foreground">Verified Hours</div>
          <div className="mt-1 truncate text-2xl font-bold text-teal-700 dark:text-teal-300">
            <AnimatedCounter value={user?.total_verified_hours ?? 0} decimals={1} suffix=" hrs" />
          </div>
        </AnimatedCard>
        <AnimatedCard delay={0.05} className="min-w-0 overflow-hidden rounded-2xl border border-border border-t-2 border-t-ember-500 bg-card p-4 shadow-sm">
          <div className="text-xs font-medium text-muted-foreground">Upcoming Shifts</div>
          <div className="mt-1 truncate text-2xl font-bold text-ember-600 dark:text-ember-400">
            <AnimatedCounter value={shifts.length} />
          </div>
        </AnimatedCard>
        <AnimatedCard delay={0.1} className="min-w-0 overflow-hidden rounded-2xl border border-border border-t-2 border-t-teal-600 bg-card p-4 shadow-sm">
          <div className="text-xs font-medium text-muted-foreground">Background Check</div>
          <div className="mt-2">
            <StatusBadge value={user?.background_check_status || "pending"} />
          </div>
        </AnimatedCard>
      </div>

      {/* Events Near Me Widget */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2 className="flex min-w-0 items-center gap-2 text-base font-bold">
            <MapPin className="h-4 w-4 shrink-0 text-teal-600" />
            <span className="truncate">{t("dashboard.eventsNearMe")}</span>
          </h2>
          <Link to="/nearby" className="shrink-0 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
            {t("dashboard.viewAllNearby")} →
          </Link>
        </div>

        {nearby.length === 0 ? (
          <p className="text-sm text-slate-500">No nearby events found. Open Nearby Map to adjust your city or radius.</p>
        ) : (
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            {nearby.map((ev) => {
              const meta = `${ev.cause} • ${ev.city} • ${formatIndianDate(ev.start_at)}`;
              return (
                <div
                  key={ev.id}
                  className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <Link
                        to={`/events/${ev.id}`}
                        title={ev.title}
                        className="min-w-0 flex-1 font-semibold line-clamp-2 [overflow-wrap:anywhere] hover:text-teal-700 dark:hover:text-teal-400"
                      >
                        {ev.title}
                      </Link>
                      {typeof ev.distance_km === "number" && (
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                          {ev.distance_km} km
                        </span>
                      )}
                    </div>
                    <div title={meta} className="mt-1 truncate text-xs text-slate-500">
                      {meta}
                    </div>
                  </div>
                  <div className="mt-auto pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <span className="min-w-0 flex-1 text-xs font-medium text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                        {ev.open_spots} spots left
                      </span>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {ev.lat !== null && ev.lng !== null && (
                          <a
                            href={buildDirectionsUrl(ev.lat, ev.lng)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            <Navigation className="h-3 w-3" /> Directions
                          </a>
                        )}
                        <Link
                          to={`/events/${ev.id}`}
                          className="shrink-0 rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                          View
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
            <h2 className="flex min-w-0 items-center gap-2 text-base font-bold">
              <Calendar className="h-4 w-4 shrink-0 text-teal-600" />
              <span className="truncate">{t("dashboard.myUpcomingShifts")}</span>
            </h2>
            <Link to="/shifts" className="shrink-0 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
              Schedule →
            </Link>
          </div>
          {shifts.length === 0 ? (
            <p className="text-sm text-slate-500">No shifts signed up yet.</p>
          ) : (
            <div className="min-w-0 space-y-2.5">
              {shifts.slice(0, 4).map((sh) => (
                <div key={sh.id} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div title={sh.title} className="font-semibold line-clamp-2 [overflow-wrap:anywhere]">
                    {sh.title}
                  </div>
                  <div title={sh.event?.title || ""} className="mt-0.5 truncate text-slate-500">
                    {sh.event?.title}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-teal-700 dark:text-teal-400">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{formatIndianDateTime(sh.start_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-base font-bold">{t("dashboard.myApplications")}</h2>
          {apps.length === 0 ? (
            <p className="text-sm text-slate-500">You haven't applied to any events yet.</p>
          ) : (
            <div className="min-w-0 space-y-2.5">
              {apps.slice(0, 5).map((app) => (
                <div
                  key={app.id}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/events/${app.event_id}`}
                      title={app.event?.title || "Event"}
                      className="block truncate font-semibold [overflow-wrap:anywhere] hover:underline"
                    >
                      {app.event?.title || "Event"}
                    </Link>
                    <div title={app.event?.city || ""} className="truncate text-slate-500">
                      {app.event?.city}
                    </div>
                  </div>
                  <StatusBadge value={app.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
