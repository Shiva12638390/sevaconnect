import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, Calendar, Compass, MapPin, Search, ShieldCheck, Users } from "lucide-react";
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
import { useToast } from "../../components/ui/ToastProvider";
import { useAuth } from "../../contexts/AuthContext";
import { API_BASE } from "../../lib/apiConfig";
import {
  formatCountLabel,
  formatIndianNumber,
  formatIndianTimeRange,
  formatRelativeIst,
  pluralize
} from "../../lib/formatters";
import { EventItem } from "../../types";

const PAGE_SIZE = 12;

type EventBucketTab = "active" | "upcoming" | "ongoing" | "completed";

const CAUSE_ITEMS = [
  { value: "", label: "All Causes" },
  { value: "Education", label: "Education" },
  { value: "Healthcare", label: "Healthcare" },
  { value: "Environment", label: "Environment" },
  { value: "Food Security", label: "Food Security" },
  { value: "Women Empowerment", label: "Women Empowerment" },
  { value: "Disaster Relief", label: "Disaster Relief" }
];

function isEventEnded(ev: EventItem): boolean {
  if (ev.status === "completed" || ev.status === "cancelled") return true;
  const endMs = new Date(ev.end_at).getTime();
  return Number.isFinite(endMs) && endMs <= Date.now();
}

function resolveCoverUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/api/")) {
    const baseWithoutApi = API_BASE.replace(/\/api$/, "");
    return `${baseWithoutApi}${url}`;
  }
  return url;
}

export function EventsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [bucketTab, setBucketTab] = useState<EventBucketTab>("active");
  const [q, setQ] = useState("");
  const [cause, setCause] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bookmarkingId, setBookmarkingId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const load = async (overrides?: {
    q?: string;
    cause?: string;
    openOnly?: boolean;
    bucketTab?: EventBucketTab;
  }) => {
    setLoading(true);
    setError("");
    const activeQ = overrides?.q ?? q;
    const activeCause = overrides?.cause ?? cause;
    const activeOpenOnly = overrides?.openOnly ?? openOnly;
    const activeTab = overrides?.bucketTab ?? bucketTab;
    try {
      const params = new URLSearchParams();
      if (activeTab === "upcoming" || activeTab === "ongoing" || activeTab === "completed") {
        params.set("bucket", activeTab);
      } else {
        params.set("bucket", "all");
      }
      if (activeQ.trim()) params.set("q", activeQ.trim());
      if (activeCause) params.set("cause", activeCause);
      if (activeOpenOnly) params.set("open_spots_only", "true");
      const res = await apiFetch<{ items: EventItem[] }>(`/events?${params.toString()}`);
      const filtered =
        activeTab === "active"
          ? res.items.filter((ev) => !isEventEnded(ev) && ev.status !== "draft")
          : activeTab === "upcoming"
          ? res.items.filter((ev) => !isEventEnded(ev))
          : res.items;
      setEvents(filtered);
      setPage(1);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Unable to load events right now.";
      setError(msg);
      toast({ message: msg, tone: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [cause, openOnly, bucketTab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    load();
  };

  const resetFilters = () => {
    setQ("");
    setCause("");
    setOpenOnly(false);
    setBucketTab("active");
    load({ q: "", cause: "", openOnly: false, bucketTab: "active" });
  };

  const handleToggleBookmark = async (ev: EventItem) => {
    if (!user) {
      toast({ message: "Sign in to bookmark volunteer opportunities.", tone: "info" });
      return;
    }
    setBookmarkingId(ev.id);
    const nextState = !ev.is_bookmarked;
    try {
      await apiFetch(`/events/${ev.id}/bookmark`, {
        method: nextState ? "POST" : "DELETE"
      });
      setEvents((prev) =>
        prev.map((item) => (item.id === ev.id ? { ...item, is_bookmarked: nextState } : item))
      );
      toast({
        message: nextState ? `Saved "${ev.title}" to bookmarks.` : `Removed "${ev.title}" from bookmarks.`,
        tone: "success"
      });
    } catch (err) {
      toast({
        message: err instanceof ApiError ? err.message : "Could not update bookmark.",
        tone: "error"
      });
    } finally {
      setBookmarkingId(null);
    }
  };

  const bucketTabs = useMemo(
    () => [
      { id: "active" as const, label: "Upcoming & Active" },
      { id: "upcoming" as const, label: "Upcoming Only" },
      { id: "ongoing" as const, label: "Ongoing Now" },
      { id: "completed" as const, label: "Completed / Ended" }
    ],
    []
  );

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

        <Card className="glass-card">
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Event timeframe">
              {bucketTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={bucketTab === tab.id}
                  onClick={() => setBucketTab(tab.id)}
                  className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                    bucketTab === tab.id
                      ? "bg-teal-700 text-white shadow-sm"
                      : "border border-border bg-card text-foreground/80 hover:bg-muted"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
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
                const ended = isEventEnded(ev);
                const coverSrc = !brokenImages[ev.id] ? resolveCoverUrl(ev.cover_image_url) : null;
                return (
                  <StaggerItem key={ev.id} className="min-w-0">
                    <Card className="glass-card flex h-full min-w-0 flex-col justify-between overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500/40 hover:shadow-md">
                      {coverSrc && (
                        <div className="h-36 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                          <img
                            src={coverSrc}
                            alt={ev.title}
                            loading="lazy"
                            onError={() => setBrokenImages((prev) => ({ ...prev, [ev.id]: true }))}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <CardContent className="flex h-full min-w-0 flex-col justify-between p-4">
                        <div className="min-w-0">
                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <CauseBadge cause={ev.cause} size="sm" />
                              {ended ? (
                                <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  Event Ended
                                </span>
                              ) : (
                                <StatusBadge value={ev.status} />
                              )}
                              {ev.verified_ngo !== false && (
                                <span
                                  title="Verified NGO"
                                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                >
                                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                  Verified
                                </span>
                              )}
                            </div>
                            {user && (
                              <button
                                type="button"
                                disabled={bookmarkingId === ev.id}
                                onClick={() => handleToggleBookmark(ev)}
                                aria-label={ev.is_bookmarked ? "Remove bookmark" : "Save bookmark"}
                                title={ev.is_bookmarked ? "Saved" : "Save opportunity"}
                                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${
                                  ev.is_bookmarked
                                    ? "border-teal-600 bg-teal-50 text-teal-700 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-300"
                                    : "border-border bg-card text-muted-foreground hover:bg-muted"
                                }`}
                              >
                                <Bookmark className={`h-3.5 w-3.5 ${ev.is_bookmarked ? "fill-current" : ""}`} />
                              </button>
                            )}
                          </div>

                          <Link
                            to={`/events/${ev.id}`}
                            title={ev.title}
                            className="mt-3 block min-w-0 truncate text-base font-bold text-slate-900 hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400"
                          >
                            {ev.title}
                          </Link>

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
                                  title={s.replace(/_/g, " ")}
                                  className="max-w-full truncate rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                  {s.replace(/_/g, " ")}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-4 pt-2">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                            <div className="min-w-0 flex-1 space-y-1 text-slate-600 dark:text-slate-300">
                              <div
                                title={formatIndianTimeRange(ev.start_at, ev.end_at)}
                                className="flex min-w-0 items-center gap-1.5"
                              >
                                <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                                <span className="truncate">{formatRelativeIst(ev.start_at)}</span>
                              </div>
                              <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                                <Users className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                                <span>
                                  {formatIndianNumber(ev.open_spots)}/{formatIndianNumber(ev.volunteers_needed)}{" "}
                                  {pluralize(ev.volunteers_needed, "spot")} open
                                </span>
                              </div>
                            </div>

                            {ended ? (
                              <Button type="button" size="sm" disabled variant="secondary" className="shrink-0">
                                Event Ended
                              </Button>
                            ) : (
                              <Link
                                to={`/events/${ev.id}`}
                                className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-800"
                              >
                                Details &amp; Shifts
                              </Link>
                            )}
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
