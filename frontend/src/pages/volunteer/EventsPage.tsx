import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { apiFetch } from "../../api/client";
import { StatusBadge } from "../../components/shared/StatusBadge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "../../components/ui/select";
import { formatIndianDateTime } from "../../lib/formatters";
import { EventItem } from "../../types";

const CAUSE_ITEMS = [
  { value: "", label: "All Causes" },
  { value: "Education", label: "Education" },
  { value: "Healthcare", label: "Healthcare" },
  { value: "Environment", label: "Environment" },
  { value: "Food Security", label: "Food Security" },
  { value: "Women Empowerment", label: "Women Empowerment" },
  { value: "Disaster Relief", label: "Disaster Relief" }
];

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
    <div className="min-w-0 space-y-5">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold [overflow-wrap:anywhere]">Volunteer Opportunities & Events</h1>
        <Link
          to="/nearby"
          className="inline-flex shrink-0 items-center justify-center rounded-xl border border-teal-600 px-4 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950"
        >
          Switch to Nearby Map →
        </Link>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-0 flex-1 basis-[200px]">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            aria-label="Search events, causes, or cities"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search events, causes, or cities..."
            className="h-10 min-w-0 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-xs font-medium text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow] focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div className="w-full min-w-0 sm:w-48">
          <Select
            items={CAUSE_ITEMS}
            value={cause}
            onValueChange={(val) => {
              if (val !== null) setCause(val);
            }}
          >
            <SelectTrigger aria-label="Filter by cause">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CAUSE_ITEMS.map((item) => (
                <SelectItem key={item.value || "all"} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
          Open spots only
        </label>
        <button
          type="button"
          onClick={load}
          className="h-10 shrink-0 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
        >
          Filter
        </button>
      </div>

      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        {events.map((ev) => {
          const locationText = `${ev.cause} • ${ev.address}, ${ev.city}`;
          return (
            <div
              key={ev.id}
              className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="min-w-0">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <h2
                    title={ev.title}
                    className="min-w-0 flex-1 text-base font-bold line-clamp-2 [overflow-wrap:anywhere]"
                  >
                    {ev.title}
                  </h2>
                  <StatusBadge value={ev.status} />
                </div>
                <div title={locationText} className="mt-1 truncate text-xs text-slate-500">
                  {locationText}
                </div>
                <p className="mt-2 line-clamp-3 text-xs text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                  {ev.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ev.required_skills.map((s) => (
                    <span
                      key={s}
                      className="max-w-full truncate rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] dark:bg-slate-800"
                    >
                      {s.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-auto pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {formatIndianDateTime(ev.start_at)} •{" "}
                    <strong className="whitespace-nowrap">
                      {ev.open_spots}/{ev.volunteers_needed}
                    </strong>{" "}
                    open
                  </span>
                  <Link
                    to={`/events/${ev.id}`}
                    className="shrink-0 rounded-xl bg-teal-700 px-3.5 py-1.5 font-semibold text-white hover:bg-teal-800"
                  >
                    Details & Shifts
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
