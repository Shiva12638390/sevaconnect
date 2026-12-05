import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { apiFetch } from "../../api/client";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { EventItem } from "../../types";

export function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [q, setQ] = useState("");
  const [cause, setCause] = useState("");
  const [openOnly, setOpenOnly] = useState(false);

  const load = async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (cause) params.set("cause", cause);
    if (openOnly) params.set("open_spots_only", "true");
    const res = await apiFetch<{ items: EventItem[] }>(`/events?${params.toString()}`);
    setEvents(res.items);
  };

  useEffect(() => {
    load();
  }, [cause, openOnly]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold">Volunteer Opportunities & Events</h1>
        <Link
          to="/nearby"
          className="rounded-xl border border-teal-600 px-4 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950"
        >
          Switch to Nearby Map →
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search events, causes, or cities..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <select
          value={cause}
          onChange={(e) => setCause(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">All Causes</option>
          <option value="Education">Education</option>
          <option value="Healthcare">Healthcare</option>
          <option value="Environment">Environment</option>
          <option value="Food Security">Food Security</option>
          <option value="Women Empowerment">Women Empowerment</option>
          <option value="Disaster Relief">Disaster Relief</option>
        </select>
        <label className="flex items-center gap-2 text-xs font-medium">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
          Open spots only
        </label>
        <button onClick={load} className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white">
          Filter
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {events.map((ev) => (
          <div
            key={ev.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-bold">{ev.title}</h2>
                <StatusBadge value={ev.status} />
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {ev.cause} • {ev.address}, {ev.city}
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {ev.required_skills.map((s) => (
                  <span key={s} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] dark:bg-slate-800">
                    {s.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
              <span>
                {new Date(ev.start_at).toLocaleString()} •{" "}
                <strong>
                  {ev.open_spots}/{ev.volunteers_needed}
                </strong>{" "}
                open
              </span>
              <Link
                to={`/events/${ev.id}`}
                className="rounded-xl bg-teal-700 px-3.5 py-1.5 font-semibold text-white hover:bg-teal-800"
              >
                Details & Shifts
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
