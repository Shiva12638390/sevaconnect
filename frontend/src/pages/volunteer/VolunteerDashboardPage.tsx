import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { BellRing, Calendar, Clock, MapPin, Navigation, QrCode } from "lucide-react";
import { apiFetch } from "../../api/client";
import { buildDirectionsUrl } from "../../components/map/NearbyMap";
import { AnimatedCard, AnimatedCounter, MotionButton } from "../../components/motion/MotionPrimitives";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { useAuth } from "../../contexts/AuthContext";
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
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Welcome, {user?.full_name}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {user?.city || "Location unset"} • Status: <StatusBadge value={user?.status || "pending"} />
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/my-qr"
            className="inline-flex items-center gap-2 rounded-xl border border-teal-700 px-4 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/50"
          >
            <QrCode className="h-4 w-4" /> My QR / ID Card
          </Link>
          <MotionButton
            onClick={handleEnablePush}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              pushSubscribed
                ? "border border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                : "bg-teal-700 text-white hover:bg-teal-800"
            }`}
          >
            <BellRing className="h-4 w-4" />
            {pushSubscribed ? t("dashboard.pushEnabled") : t("dashboard.enablePush")}
          </MotionButton>
        </div>
      </div>

      {pushMsg && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-900 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200">
          {pushMsg}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <AnimatedCard className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Verified Hours</div>
          <div className="mt-1 text-2xl font-bold text-teal-700 dark:text-teal-400">
            <AnimatedCounter value={user?.total_verified_hours ?? 0} decimals={1} suffix=" hrs" />
          </div>
        </AnimatedCard>
        <AnimatedCard delay={0.05} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Upcoming Shifts</div>
          <div className="mt-1 text-2xl font-bold">
            <AnimatedCounter value={shifts.length} />
          </div>
        </AnimatedCard>
        <AnimatedCard delay={0.1} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Background Check</div>
          <div className="mt-2">
            <StatusBadge value={user?.background_check_status || "pending"} />
          </div>
        </AnimatedCard>
      </div>

      {/* Events Near Me Widget */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <MapPin className="h-4 w-4 text-teal-600" />
            {t("dashboard.eventsNearMe")}
          </h2>
          <Link to="/nearby" className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
            {t("dashboard.viewAllNearby")} →
          </Link>
        </div>

        {nearby.length === 0 ? (
          <p className="text-sm text-slate-500">No nearby events found. Open Nearby Map to adjust your city or radius.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {nearby.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/events/${ev.id}`} className="font-semibold hover:text-teal-700 dark:hover:text-teal-400">
                      {ev.title}
                    </Link>
                    {typeof ev.distance_km === "number" && (
                      <span className="shrink-0 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                        {ev.distance_km} km
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {ev.cause} • {ev.city} • {new Date(ev.start_at).toLocaleDateString()}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {ev.open_spots} spots left
                  </span>
                  <div className="flex gap-2">
                    {ev.lat !== null && ev.lng !== null && (
                      <a
                        href={buildDirectionsUrl(ev.lat, ev.lng)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        <Navigation className="h-3 w-3" /> Directions
                      </a>
                    )}
                    <Link
                      to={`/events/${ev.id}`}
                      className="rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      View
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Calendar className="h-4 w-4 text-teal-600" />
              {t("dashboard.myUpcomingShifts")}
            </h2>
            <Link to="/shifts" className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
              Schedule →
            </Link>
          </div>
          {shifts.length === 0 ? (
            <p className="text-sm text-slate-500">No shifts signed up yet.</p>
          ) : (
            <div className="space-y-2.5">
              {shifts.slice(0, 4).map((sh) => (
                <div key={sh.id} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="font-semibold">{sh.title}</div>
                  <div className="mt-0.5 text-slate-500">{sh.event?.title}</div>
                  <div className="mt-1 flex items-center gap-1 text-teal-700 dark:text-teal-400">
                    <Clock className="h-3.5 w-3.5" />
                    {new Date(sh.start_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-base font-bold">{t("dashboard.myApplications")}</h2>
          {apps.length === 0 ? (
            <p className="text-sm text-slate-500">You haven't applied to any events yet.</p>
          ) : (
            <div className="space-y-2.5">
              {apps.slice(0, 5).map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <Link to={`/events/${app.event_id}`} className="font-semibold hover:underline">
                      {app.event?.title || "Event"}
                    </Link>
                    <div className="text-slate-500">{app.event?.city}</div>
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
