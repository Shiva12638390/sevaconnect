import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, Clock, Download, MapPin, Printer } from "lucide-react";
import { apiFetch, ApiError, downloadAuthenticatedFile } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { getOfflineShifts, saveOfflineShifts } from "../../lib/offlineDb";
import { ShiftItem } from "../../types";

export function MyShiftsPage() {
  const { user } = useAuth();
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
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
    const day = new Date(sh.start_at).toLocaleDateString(undefined, {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric"
    });
    acc[day] = acc[day] || [];
    acc[day].push(sh);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {user?.role === "volunteer" ? "My Shift Schedule" : "Event Shifts Calendar"}
          </h1>
          <p className="text-xs text-slate-500">
            Automatic overlap conflict protection prevents double-booking across events.
          </p>
        </div>
        <div className="no-print flex gap-2">
          <button
            onClick={() => downloadAuthenticatedFile("/reports/volunteers/me/schedule.pdf", "my-shift-schedule.pdf")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" /> Schedule PDF
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold dark:border-slate-700"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      {offlineFallback && (
        <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          Offline Mode: displaying your cached upcoming shift schedule.
        </div>
      )}
      {error && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      {Object.keys(grouped).length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <Calendar className="mx-auto mb-2 h-6 w-6 text-slate-400" />
          No shifts scheduled yet. Apply to an event and pick a shift once approved!
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([day, list]) => (
            <div
              key={day}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="mb-3 text-sm font-bold text-teal-700 dark:text-teal-400">{day}</h2>
              <div className="space-y-3">
                {list.map((sh) => (
                  <div
                    key={sh.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center dark:border-slate-800"
                  >
                    <div>
                      <div className="font-semibold text-sm">{sh.title}</div>
                      {sh.event && (
                        <Link
                          to={`/events/${sh.event.id}`}
                          className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                        >
                          {sh.event.title}
                        </Link>
                      )}
                      <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {new Date(sh.start_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                          {new Date(sh.end_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {sh.event && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" /> {sh.event.city}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-500">
                        {sh.assigned_count}/{sh.capacity} filled
                      </span>
                      {user?.role === "volunteer" && (
                        <button
                          onClick={() => handleLeave(sh.id)}
                          className="rounded-lg border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                        >
                          Leave
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
