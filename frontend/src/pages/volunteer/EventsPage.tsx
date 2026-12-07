import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, Compass, MapPin, Search, Users } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { PageTransition, StaggerItem, StaggerList } from "../../components/motion/MotionPrimitives";
import { CauseBadge } from "../../components/shared/CauseBadge";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { formatCountLabel, formatIndianDateTime, formatIndianNumber, pluralize } from "../../lib/formatters";
import { EventItem } from "../../types";

const PAGE_SIZE = 12;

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
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async (overrides?: { q?: string; cause?: string; openOnly?: boolean }) => {
    setLoading(true);
    setError("");
    const activeQ = overrides?.q ?? q;
    const activeCause = overrides?.cause ?? cause;
    const activeOpenOnly = overrides?.openOnly ?? openOnly;
    try {
      const params = new URLSearchParams();
      if (activeQ.trim()) params.set("q", activeQ.trim());
      if (activeCause) params.set("cause", activeCause);
      if (activeOpenOnly) params.set("open_spots_only", "true");
      const res = await apiFetch<{ items: EventItem[] }>(`/events?${params.toString()}`);
      setEvents(res.items);
      setPage(1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load events right now.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [cause, openOnly]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    load();
  };

  const resetFilters = () => {
    setQ("");
    setCause("");
    setOpenOnly(false);
    load({ q: "", cause: "", openOnly: false });
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-5">
        <PageHeader
          eyebrow="Opportunity Directory"
          title="Volunteer Opportunities & Events"
          subtitle="Browse active NGO missions across causes, review shift availability, and apply online."
          actions={
            <Link
              to="/nearby"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-teal-600 bg-card px-4 text-xs font-semibold text-teal-700 transition hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/60"
            >
              <Compass className="h-4 w-4" />
              Switch to Nearby Map
            </Link>
          }
        />

        <Card>
          <CardContent className="p-4">
            <form onSubmit={handleSubmit} className="flex min-w-0 flex-wrap items-center gap-3">
              <div className="relative min-w-0 flex-1 basis-[220px]">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  aria-label="Search events, causes, or cities"
                  value={q}
                  maxLength={120}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search events, causes, or cities..."
                  className="pl-9"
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

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={openOnly}
                  onChange={(e) => setOpenOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Open spots only
              </label>

              <Button type="submit" loading={loading} className="shrink-0">
                Filter
              </Button>
            </form>
          </CardContent>
        </Card>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full rounded-2xl" />
            <Skeleton className="h-56 w-full rounded-2xl" />
            <Skeleton className="h-56 w-full rounded-2xl" />
            <Skeleton className="h-56 w-full rounded-2xl" />
          </div>
        ) : events.length === 0 ? (
          <EmptyState
            icon={<Compass className="h-5 w-5" />}
            title="No volunteer events match your filters"
            description="Try clearing the keyword search or switching causes to see all active opportunities."
            action={
              <>
                {(q || cause || openOnly) && (
                  <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                    Reset Filters
                  </Button>
                )}
                <Link
                  to="/nearby"
                  className="inline-flex h-9 items-center justify-center rounded-xl bg-teal-700 px-3.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Open Nearby Map
                </Link>
              </>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Showing <strong className="text-foreground">{formatCountLabel(events.length, "opportunity", "opportunities")}</strong>
              </span>
              {events.length > PAGE_SIZE && (
                <span>
                  Page {page} of {Math.ceil(events.length / PAGE_SIZE)}
                </span>
              )}
            </div>
            <StaggerList
              className={`grid min-w-0 gap-4 ${
                events.length === 1
                  ? "max-w-2xl grid-cols-1"
                  : events.length === 2
                  ? "grid-cols-1 md:grid-cols-2"
                  : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
              }`}
            >
              {events.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((ev) => {
                const locationText = `${ev.address}, ${ev.city}`;
                return (
                  <StaggerItem key={ev.id} className="min-w-0">
                    <Card className="flex h-full min-w-0 flex-col justify-between overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500/40 hover:shadow-md">
                      <CardContent className="flex h-full min-w-0 flex-col justify-between p-5">
                        <div className="min-w-0">
                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                            <CauseBadge cause={ev.cause} size="sm" />
                            <StatusBadge value={ev.status} />
                          </div>

                          <h2
                            title={ev.title}
                            className="mt-3 min-w-0 text-base font-bold text-slate-900 line-clamp-2 [overflow-wrap:anywhere] dark:text-slate-100"
                          >
                            {ev.title}
                          </h2>

                          <div
                            title={locationText}
                            className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"
                          >
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                            <span className="truncate">{locationText}</span>
                          </div>

                          <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                            {ev.description}
                          </p>

                          {ev.required_skills.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {ev.required_skills.map((s) => (
                                <span
                                  key={s}
                                  className="max-w-full truncate rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                  {s.replace(/_/g, " ")}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-4 pt-2">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
                            <div className="min-w-0 flex-1 space-y-1 text-slate-600 dark:text-slate-300">
                              <div className="flex items-center gap-1.5 [overflow-wrap:anywhere]">
                                <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                                <span>{formatIndianDateTime(ev.start_at)}</span>
                              </div>
                              <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                                <Users className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                                <span>
                                  {formatIndianNumber(ev.open_spots)}/{formatIndianNumber(ev.volunteers_needed)}{" "}
                                  {pluralize(ev.volunteers_needed, "spot")} open
                                </span>
                              </div>
                            </div>

                            <Link
                              to={`/events/${ev.id}`}
                              className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-800"
                            >
                              Details &amp; Shifts
                            </Link>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </StaggerItem>
                );
              })}
            </StaggerList>
            {events.length > PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="px-2 font-mono text-xs text-muted-foreground">
                  {page} / {Math.ceil(events.length / PAGE_SIZE)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= Math.ceil(events.length / PAGE_SIZE)}
                  onClick={() => setPage((p) => Math.min(Math.ceil(events.length / PAGE_SIZE), p + 1))}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </PageTransition>
  );
}
