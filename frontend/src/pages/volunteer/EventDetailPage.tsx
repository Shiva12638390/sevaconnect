import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { AlertTriangle, Calendar, MapPin, Navigation } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { EventChatPanel } from "../../components/chat/EventChatPanel";
import { EventFeedbackPanel } from "../../components/events/EventFeedbackPanel";
import { buildDirectionsUrl, NearbyMap } from "../../components/map/NearbyMap";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { useAuth } from "../../contexts/AuthContext";
import { ApplicationItem, EventItem, ShiftItem } from "../../types";

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { user } = useAuth();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [myApp, setMyApp] = useState<ApplicationItem | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAll = async () => {
    if (!id) return;
    try {
      const [ev, sh] = await Promise.all([
        apiFetch<EventItem>(`/events/${id}`),
        apiFetch<{ items: ShiftItem[] }>(`/events/${id}/shifts`)
      ]);
      setEvent(ev);
      setShifts(sh.items);

      if (user?.role === "volunteer") {
        const myApps = await apiFetch<{ items: ApplicationItem[] }>("/applications/me");
        const found = myApps.items.find((a) => a.event_id === id && a.status !== "withdrawn") || null;
        setMyApp(found);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load event.");
    }
  };

  useEffect(() => {
    loadAll();
  }, [id, user?.id]);

  const handleApply = async () => {
    if (!id) return;
    setError("");
    setMessage("");
    try {
      const res = await apiFetch<ApplicationItem>(`/events/${id}/apply`, {
        method: "POST",
        body: JSON.stringify({ note })
      });
      setMyApp(res);
      setMessage("Application submitted! An Admin or Coordinator will review it shortly.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit application.");
    }
  };

  const handleWithdraw = async () => {
    if (!myApp) return;
    setError("");
    try {
      await apiFetch(`/applications/${myApp.id}`, { method: "DELETE" });
      setMyApp(null);
      setMessage("Application withdrawn.");
      loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to withdraw.");
    }
  };

  const handleShiftToggle = async (shift: ShiftItem) => {
    setError("");
    setMessage("");
    try {
      const method = shift.is_signed_up ? "DELETE" : "POST";
      await apiFetch(`/shifts/${shift.id}/signup`, { method });
      setMessage(shift.is_signed_up ? "Removed from shift." : `Signed up for '${shift.title}'.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Shift action failed.");
    }
  };

  if (!event) {
    return <div className="p-8 text-center text-sm text-slate-500">{error || t("common.loading")}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
              {event.cause}
            </span>
            <h1 className="mt-1 text-2xl font-bold">{event.title}</h1>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {event.address}, {event.city} ({event.pincode})
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" /> {new Date(event.start_at).toLocaleString()} –{" "}
                {new Date(event.end_at).toLocaleTimeString()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge value={event.status} />
            {event.lat !== null && event.lng !== null && (
              <a
                href={buildDirectionsUrl(event.lat, event.lng)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Navigation className="h-3.5 w-3.5" /> {t("nearby.getDirections")}
              </a>
            )}
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{event.description}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          {event.required_skills.map((s) => (
            <span key={s} className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
              {s.replace(/_/g, " ")}
            </span>
          ))}
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {message && (
          <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            {message}
          </div>
        )}

        {user?.role === "volunteer" && (
          <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
            {myApp ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm">
                  <span>Application Status:</span>
                  <StatusBadge value={myApp.status} />
                </div>
                <button
                  onClick={handleWithdraw}
                  className="rounded-xl border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                >
                  {t("events.withdraw")}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional note about your skills or availability..."
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  onClick={handleApply}
                  disabled={event.status !== "open"}
                  className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {t("events.apply")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Shifts Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold">{t("events.shiftsTitle")}</h2>
        {user?.role === "volunteer" && myApp?.status !== "approved" && (
          <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{t("events.shiftApprovedHint")}</p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {shifts.map((sh) => (
            <div key={sh.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-sm">{sh.title}</div>
                <span className="text-xs font-medium text-slate-500">
                  {sh.assigned_count}/{sh.capacity} filled
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {new Date(sh.start_at).toLocaleString()} – {new Date(sh.end_at).toLocaleTimeString()}
              </div>
              {sh.description && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{sh.description}</p>}
              {user?.role === "volunteer" && (
                <div className="mt-3">
                  <button
                    onClick={() => handleShiftToggle(sh)}
                    disabled={myApp?.status !== "approved" || (!sh.is_signed_up && sh.open_spots <= 0)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-45 ${
                      sh.is_signed_up
                        ? "border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                        : "bg-teal-700 text-white hover:bg-teal-800"
                    }`}
                  >
                    {sh.is_signed_up ? t("events.leaveShift") : t("events.signUpShift")}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {event.lat !== null && event.lng !== null && (
        <NearbyMap
          origin={{ lat: event.lat, lng: event.lng, label: event.title }}
          radiusKm={2}
          events={[event]}
          heightClass="h-64"
        />
      )}

      <EventFeedbackPanel
        eventId={event.id}
        canVolunteerRate={user?.role === "volunteer" && (myApp?.status === "approved" || event.status === "completed")}
      />

      <EventChatPanel eventId={event.id} />
    </div>
  );
}
