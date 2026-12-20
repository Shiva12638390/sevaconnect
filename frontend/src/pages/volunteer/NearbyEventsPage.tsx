import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import {
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Filter,
  LayoutGrid,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X
} from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { buildDirectionsUrl, NearbyMap } from "../../components/map/NearbyMap";
import { PageTransition } from "../../components/motion/MotionPrimitives";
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
import { getCauseMeta } from "../../lib/causes";
import {
  formatDistanceKm,
  formatEstimatedEta,
  formatIndianNumber,
  formatIndianTimeRange,
  formatRelativeIst,
  pluralize
} from "../../lib/formatters";
import {
  buildInitialSearchLocation,
  reverseGeocodeCoords,
  searchIndiaLocationsAutocomplete,
  SearchLocation,
  type StructuredAddress
} from "../../lib/locationSearch";
import { SUGGESTED_SKILLS } from "../../lib/schemas";
import { EventItem } from "../../types";

const PAGE_SIZE = 12;

const CAUSES = [
  "",
  "Education",
  "Healthcare",
  "Environment",
  "Food Security",
  "Women Empowerment",
  "Disaster Relief"
] as const;

type SortOption = "distance" | "date" | "spots_left";
type DatePreset = "any" | "today" | "week" | "month" | "custom";
type ViewMode = "map" | "list";

function isEventEnded(ev: EventItem): boolean {
  if (ev.status === "completed" || ev.status === "cancelled" || ev.status === "draft") return true;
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

function computePresetRange(preset: DatePreset, customFrom: string, customTo: string): { from?: string; to?: string } {
  const now = new Date();
  if (preset === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return { from: start.toISOString(), to: end.toISOString() };
  }
  if (preset === "week") {
    const end = new Date(now.getTime() + 7 * 86400000);
    return { from: now.toISOString(), to: end.toISOString() };
  }
  if (preset === "month") {
    const end = new Date(now.getTime() + 30 * 86400000);
    return { from: now.toISOString(), to: end.toISOString() };
  }
  if (preset === "custom") {
    const out: { from?: string; to?: string } = {};
    if (customFrom) out.from = new Date(`${customFrom}T00:00:00+05:30`).toISOString();
    if (customTo) out.to = new Date(`${customTo}T23:59:59+05:30`).toISOString();
    return out;
  }
  return {};
}

export function NearbyEventsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [searchLocation, setSearchLocation] = useState<SearchLocation>(() => buildInitialSearchLocation(user));
  const [cityQuery, setCityQuery] = useState(searchLocation.label || searchLocation.city);
  const [citySuggestions, setCitySuggestions] = useState<StructuredAddress[]>([]);
  const [searchingCities, setSearchingCities] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [gpsDeniedBanner, setGpsDeniedBanner] = useState(false);

  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [sortBy, setSortBy] = useState<SortOption>("distance");
  const [viewMode, setViewMode] = useState<ViewMode>("map");
  const [cause, setCause] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("any");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [freeSlotsOnly, setFreeSlotsOnly] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(true);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [totalEvents, setTotalEvents] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [bookmarkingId, setBookmarkingId] = useState<string | null>(null);
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const userCommittedRef = useRef(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const cityInputRef = useRef<HTMLInputElement | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqSeqRef = useRef(0);

  const causeItems = useMemo(
    () =>
      CAUSES.map((c) => ({
        value: c,
        label: c || `Category: ${t("common.all")}`
      })),
    [t]
  );

  const sortItems = useMemo(
    () => [
      { value: "distance", label: "Sort: Nearest Distance" },
      { value: "date", label: "Sort: Soonest Date" },
      { value: "spots_left", label: "Sort: Most Spots Left" }
    ],
    []
  );

  const datePresetItems = useMemo(
    () => [
      { value: "any", label: "Date: Any Upcoming" },
      { value: "today", label: "Date: Today (IST)" },
      { value: "week", label: "Date: Next 7 Days" },
      { value: "month", label: "Date: Next 30 Days" },
      { value: "custom", label: "Date: Custom Range" }
    ],
    []
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const fetchNearby = useCallback(
    async (loc: SearchLocation, targetPage: number, append: boolean) => {
      const seq = ++reqSeqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams();
        params.set("lat", String(loc.lat));
        params.set("lng", String(loc.lng));
        params.set("radius_km", String(radiusKm));
        params.set("sort_by", sortBy);
        params.set("page", String(targetPage));
        params.set("page_size", String(PAGE_SIZE));
        if (cause) params.set("cause", cause);
        if (selectedSkills.length > 0) params.set("skills", selectedSkills.join(","));
        if (freeSlotsOnly) params.set("open_spots_only", "true");

        const range = computePresetRange(datePreset, dateFrom, dateTo);
        if (range.from) params.set("date_from", range.from);
        if (range.to) params.set("date_to", range.to);

        const res = await apiFetch<{
          items: EventItem[];
          total?: number;
          page?: number;
          page_size?: number;
        }>(`/events/nearby?${params.toString()}`);

        if (seq !== reqSeqRef.current) return;

        // Exclude ended, completed, cancelled, or draft events from Nearby Opportunities
        const activeItems = res.items.filter((ev) => !isEventEnded(ev));
        const filteredOut = res.items.length - activeItems.length;
        const reportedTotal = typeof res.total === "number" ? res.total : activeItems.length;
        setEvents((prev) => {
          const nextEvents = append ? [...prev, ...activeItems] : activeItems;
          if (res.items.length < PAGE_SIZE) {
            setTotalEvents(nextEvents.length);
          } else {
            setTotalEvents(Math.max(nextEvents.length, reportedTotal - filteredOut));
          }
          return nextEvents;
        });
        setPage(targetPage);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        const msg = err instanceof ApiError ? err.message : "Failed to load nearby opportunities.";
        setError(msg);
        toast({ message: msg, tone: "error" });
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [radiusKm, sortBy, cause, selectedSkills, freeSlotsOnly, datePreset, dateFrom, dateTo, toast]
  );

  // Sync with user's saved profile coordinates until the user manually picks a search location
  useEffect(() => {
    if (!user || userCommittedRef.current) return;
    const initial = buildInitialSearchLocation(user);
    setSearchLocation(initial);
    setCityQuery(initial.label || initial.city);
  }, [user?.id, user?.lat, user?.lng, user?.city, user?.pincode]);

  useEffect(() => {
    void fetchNearby(searchLocation, 1, false);
  }, [searchLocation, fetchNearby]);

  const handleCitySearchInput = (val: string) => {
    setCityQuery(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    const trimmed = val.trim();
    if (trimmed.length < 2) {
      setCitySuggestions([]);
      setDropdownOpen(false);
      setSearchingCities(false);
      return;
    }
    setSearchingCities(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const items = await searchIndiaLocationsAutocomplete(trimmed);
        setCitySuggestions(items);
        setDropdownOpen(true);
      } catch {
        setCitySuggestions([]);
      } finally {
        setSearchingCities(false);
      }
    }, 300);
  };

  const handleSelectCitySuggestion = (item: StructuredAddress) => {
    userCommittedRef.current = true;
    setDropdownOpen(false);
    setGpsDeniedBanner(false);
    const nextLoc: SearchLocation = {
      lat: item.lat,
      lng: item.lng,
      label: item.displayLabel || item.city || "India",
      city: item.city || item.displayLabel,
      pincode: item.pincode || "",
      source: item.pincode ? "pincode" : "city"
    };
    setCityQuery(nextLoc.label);
    setSearchLocation(nextLoc);
    toast({ message: `Searching near ${nextLoc.label}`, tone: "info" });
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = cityQuery.trim();
    if (clean.length < 2) {
      void fetchNearby(searchLocation, 1, false);
      return;
    }
    setSearchingCities(true);
    try {
      const items = await searchIndiaLocationsAutocomplete(clean);
      if (items.length > 0) {
        handleSelectCitySuggestion(items[0]);
      } else {
        toast({ message: `No matching Indian city found for "${clean}".`, tone: "warning" });
      }
    } catch {
      toast({ message: "City lookup failed; keeping previous search area.", tone: "error" });
    } finally {
      setSearchingCities(false);
    }
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsDeniedBanner(true);
      toast({
        message: "Browser geolocation unavailable. Search an Indian city or pincode instead.",
        tone: "warning"
      });
      cityInputRef.current?.focus();
      return;
    }
    setLoading(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resolved = await reverseGeocodeCoords(pos.coords.latitude, pos.coords.longitude);
          userCommittedRef.current = true;
          setGpsDeniedBanner(false);
          setCityQuery(resolved.label);
          setSearchLocation(resolved);
          toast({ message: `GPS location set to ${resolved.label}`, tone: "success" });
        } catch (err) {
          setLoading(false);
          const msg = err instanceof Error ? err.message : "Failed to resolve GPS coordinates.";
          setError(msg);
          toast({ message: msg, tone: "error" });
        }
      },
      () => {
        setLoading(false);
        setGpsDeniedBanner(true);
        toast({
          message: "GPS permission denied. Select an Indian city manually below.",
          tone: "warning"
        });
        cityInputRef.current?.focus();
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const toggleSkill = (sk: string) => {
    setSelectedSkills((prev) =>
      prev.includes(sk) ? prev.filter((item) => item !== sk) : [...prev, sk]
    );
  };

  const handleToggleBookmark = async (ev: EventItem) => {
    if (!user) {
      toast({ message: "Please sign in to save opportunities.", tone: "info" });
      navigate("/login");
      return;
    }
    setBookmarkingId(ev.id);
    const next = !ev.is_bookmarked;
    try {
      await apiFetch(`/events/${ev.id}/bookmark`, {
        method: next ? "POST" : "DELETE"
      });
      setEvents((prev) =>
        prev.map((item) => (item.id === ev.id ? { ...item, is_bookmarked: next } : item))
      );
      toast({
        message: next ? `Saved "${ev.title}"` : `Removed "${ev.title}" from saved`,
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

  const handleQuickRegister = async (ev: EventItem) => {
    if (isEventEnded(ev)) return;
    if (!user) {
      navigate(`/events/${ev.id}`);
      return;
    }
    if (user.role !== "volunteer" || ev.my_application_status) {
      navigate(`/events/${ev.id}`);
      return;
    }
    if (user.status !== "approved") {
      toast({
        message: "Your volunteer account must be approved before applying.",
        tone: "warning"
      });
      navigate(`/events/${ev.id}`);
      return;
    }
    setRegisteringId(ev.id);
    try {
      await apiFetch(`/events/${ev.id}/apply`, {
        method: "POST",
        body: JSON.stringify({ note: "" })
      });
      setEvents((prev) =>
        prev.map((item) =>
          item.id === ev.id ? { ...item, my_application_status: "pending" } : item
        )
      );
      toast({ message: `Registered application for "${ev.title}"!`, tone: "success" });
    } catch (err) {
      toast({
        message: err instanceof ApiError ? err.message : "Could not register for event.",
        tone: "error"
      });
    } finally {
      setRegisteringId(null);
    }
  };

  const resetFilters = () => {
    setRadiusKm(25);
    setSortBy("distance");
    setCause("");
    setDatePreset("any");
    setDateFrom("");
    setDateTo("");
    setSelectedSkills([]);
    setFreeSlotsOnly(false);
  };

  const hasMore = events.length < totalEvents;

  const renderEventCard = (ev: EventItem) => {
    const ended = isEventEnded(ev);
    const isFull = !ended && (ev.status === "full" || ev.open_spots <= 0);
    const appStatus = ev.my_application_status;
    const spotsFilled = Math.max(0, ev.volunteers_needed - ev.open_spots);
    const fillPct =
      ev.volunteers_needed > 0
        ? Math.min(100, Math.round((spotsFilled / ev.volunteers_needed) * 100))
        : 0;
    const coverSrc = !brokenImages[ev.id] ? resolveCoverUrl(ev.cover_image_url) : null;
    const causeMeta = getCauseMeta(ev.cause);
    const CauseIcon = causeMeta.icon;
    const locationLine = `${ev.city}${ev.pincode ? ` (${ev.pincode})` : ""}`;

    return (
      <Card
        key={ev.id}
        className="glass-card flex h-full min-w-0 flex-col justify-between overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500/40 hover:shadow-md"
      >
        <div className="min-w-0">
          {/* Cover image or themed fallback */}
          <div className="relative h-36 w-full overflow-hidden bg-gradient-to-br from-teal-900/15 via-slate-100 to-amber-500/15 dark:from-teal-950/70 dark:via-slate-900 dark:to-slate-950">
            {coverSrc ? (
              <img
                src={coverSrc}
                alt={ev.title}
                loading="lazy"
                onError={() => setBrokenImages((prev) => ({ ...prev, [ev.id]: true }))}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/50 bg-white/80 shadow-sm dark:border-slate-700 dark:bg-slate-800/80">
                  <CauseIcon className={`h-7 w-7 ${causeMeta.iconClass}`} aria-hidden="true" />
                </div>
              </div>
            )}

            <div className="absolute left-3 top-3 flex max-w-[calc(100%-56px)] flex-wrap items-center gap-1.5">
              <CauseBadge cause={ev.cause} size="sm" />
              {ev.verified_ngo !== false && (
                <span
                  title="Verified NGO"
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-800/95 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm"
                >
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  Verified NGO
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={bookmarkingId === ev.id}
              onClick={() => handleToggleBookmark(ev)}
              aria-label={ev.is_bookmarked ? "Remove saved event" : "Save event"}
              title={ev.is_bookmarked ? "Saved" : "Save event"}
              className={`absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-sm transition ${
                ev.is_bookmarked
                  ? "border-teal-600 bg-teal-700 text-white"
                  : "border-white/70 bg-white/90 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200"
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${ev.is_bookmarked ? "fill-current" : ""}`} />
            </button>
          </div>

          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {ended ? (
                <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Event Ended
                </span>
              ) : (
                <StatusBadge value={ev.status} />
              )}

              {typeof ev.distance_km === "number" && (
                <span
                  title={`Distance: ${formatDistanceKm(ev.distance_km)} (${formatEstimatedEta(ev.distance_km)} travel)`}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-950/70 dark:text-teal-200"
                >
                  {formatDistanceKm(ev.distance_km)} · {formatEstimatedEta(ev.distance_km)}
                </span>
              )}
            </div>

            <div>
              <Link
                to={`/events/${ev.id}`}
                title={ev.title}
                className="block truncate text-sm font-bold text-slate-900 hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400"
              >
                {ev.title}
              </Link>
              <div
                title={`${ev.address}, ${locationLine}`}
                className="mt-1 flex min-w-0 items-center gap-1 text-xs text-muted-foreground"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                <span className="truncate">{locationLine}</span>
              </div>
              <div
                title={formatIndianTimeRange(ev.start_at, ev.end_at)}
                className="mt-1 flex min-w-0 items-center gap-1 text-xs text-muted-foreground"
              >
                <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{formatRelativeIst(ev.start_at)}</span>
              </div>
            </div>

            <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
              {ev.description}
            </p>

            {ev.required_skills.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {ev.required_skills.slice(0, 4).map((s) => (
                  <span
                    key={s}
                    title={s.replace(/_/g, " ")}
                    className="max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {s.replace(/_/g, " ")}
                  </span>
                ))}
                {ev.required_skills.length > 4 && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    +{ev.required_skills.length - 4}
                  </span>
                )}
              </div>
            )}

            {/* Spots-left progress bar */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-100">
                  <Users className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <strong>{formatIndianNumber(ev.open_spots)}</strong>{" "}
                  {pluralize(ev.open_spots, "spot")} left
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatIndianNumber(spotsFilled)}/{formatIndianNumber(ev.volunteers_needed)} filled
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    isFull ? "bg-indigo-600" : "bg-teal-600"
                  }`}
                  style={{ width: `${fillPct}%` }}
                />
              </div>
            </div>
          </CardContent>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-4 py-3">
          {ev.lat !== null && ev.lng !== null ? (
            <a
              href={buildDirectionsUrl(ev.lat, ev.lng, searchLocation)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-foreground transition hover:bg-muted"
            >
              <Navigation className="h-3 w-3" />
              <span>Directions</span>
            </a>
          ) : (
            <span />
          )}

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to={`/events/${ev.id}`}
              className="inline-flex h-8 items-center rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
            >
              Details
            </Link>

            {ended ? (
              <Button type="button" size="sm" disabled variant="secondary" className="h-8">
                Event Ended
              </Button>
            ) : appStatus === "approved" ? (
              <Link
                to={`/events/${ev.id}`}
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-800 px-3 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Registered
              </Link>
            ) : appStatus === "pending" ? (
              <Link
                to={`/events/${ev.id}`}
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-amber-800 px-3 text-xs font-semibold text-white hover:bg-amber-900"
              >
                <Clock className="h-3.5 w-3.5" />
                Pending
              </Link>
            ) : isFull ? (
              <Button type="button" size="sm" disabled variant="secondary" className="h-8">
                Full
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                loading={registeringId === ev.id}
                onClick={() => handleQuickRegister(ev)}
                className="h-8"
              >
                Register
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-6">
        <PageHeader
          eyebrow="Hyperlocal Discovery"
          title={t("nearby.title")}
          subtitle={`Showing active opportunities within ${radiusKm} km of ${searchLocation.label}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Results layout"
                className="inline-flex rounded-xl border border-border bg-card p-1"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("map")}
                  aria-pressed={viewMode === "map"}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    viewMode === "map"
                      ? "bg-teal-700 text-white shadow-sm"
                      : "text-foreground/80 hover:bg-muted"
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  Map
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-pressed={viewMode === "list"}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    viewMode === "list"
                      ? "bg-teal-700 text-white shadow-sm"
                      : "text-foreground/80 hover:bg-muted"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  List
                </button>
              </div>

              <Button type="button" onClick={handleUseGps} loading={loading && !loadingMore} className="shrink-0">
                <LocateFixed className="h-4 w-4 shrink-0" />
                {t("nearby.useGps")}
              </Button>
            </div>
          }
        />

        {gpsDeniedBanner && (
          <div
            role="status"
            className="glass-card flex flex-wrap items-center justify-between gap-2 border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100"
          >
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <strong>GPS location access is blocked or unavailable.</strong> Search any Indian city or 6-digit pincode below to discover nearby opportunities.
            </div>
            <button
              type="button"
              onClick={() => setGpsDeniedBanner(false)}
              aria-label="Dismiss GPS notice"
              className="rounded p-1 hover:bg-amber-200/50 dark:hover:bg-amber-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Filters & Indian City Autocomplete */}
        <Card className="glass-card">
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <SlidersHorizontal className="h-3.5 w-3.5 text-teal-600" />
                <span>Search &amp; Filters</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline sm:hidden dark:text-teal-300"
                >
                  <Filter className="h-3.5 w-3.5" />
                  {filtersExpanded ? "Hide Filters" : "Show Filters"}
                </button>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline"
                >
                  Reset Filters
                </button>
              </div>
            </div>

            <form
              onSubmit={handleManualSubmit}
              className="grid min-w-0 gap-4 md:grid-cols-12 md:items-end"
            >
              {/* Indian city / pincode autocomplete */}
              <div ref={searchBoxRef} className="relative min-w-0 md:col-span-5">
                <label
                  htmlFor="nearby-city-search"
                  className="mb-1.5 block text-xs font-semibold text-foreground"
                >
                  Indian City, Locality, or Pincode
                </label>
                <div className="flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      ref={cityInputRef}
                      id="nearby-city-search"
                      value={cityQuery}
                      onChange={(e) => handleCitySearchInput(e.target.value)}
                      onFocus={() => {
                        if (citySuggestions.length > 0) setDropdownOpen(true);
                      }}
                      placeholder="Search city or pincode (e.g. Bengaluru, 560001)"
                      className="pl-9 pr-8"
                    />
                    {cityQuery && (
                      <button
                        type="button"
                        aria-label="Clear city search"
                        onClick={() => {
                          setCityQuery("");
                          setCitySuggestions([]);
                          setDropdownOpen(false);
                        }}
                        className="absolute right-2.5 top-2.5 rounded p-0.5 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <Button type="submit" loading={searchingCities} className="shrink-0">
                    Search
                  </Button>
                </div>

                {dropdownOpen && (
                  <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-xl">
                    {citySuggestions.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-muted-foreground">
                        No matching Indian cities found. Try another city or 6-digit pincode.
                      </div>
                    ) : (
                      citySuggestions.map((item, idx) => (
                        <button
                          key={`${item.lat}-${item.lng}-${idx}`}
                          type="button"
                          onClick={() => handleSelectCitySuggestion(item)}
                          className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-teal-50 dark:hover:bg-teal-950/50"
                        >
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-foreground">{item.displayLabel}</div>
                            <div className="truncate text-[11px] text-muted-foreground">
                              {[item.city, item.state, item.pincode].filter(Boolean).join(" · ")}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Radius Slider (5 to 100 km) */}
              <div className="min-w-0 md:col-span-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="nearby-radius-slider" className="font-semibold text-foreground">
                    Search Radius
                  </label>
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-teal-800 dark:bg-teal-950/70 dark:text-teal-200">
                    {radiusKm} km
                  </span>
                </div>
                <input
                  id="nearby-radius-slider"
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-teal-700"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground">
                  <span>5 km</span>
                  <span>25 km</span>
                  <span>50 km</span>
                  <span>100 km</span>
                </div>
              </div>

              {/* Sort Selector */}
              <div className="min-w-0 md:col-span-3">
                <label className="mb-1.5 block text-xs font-semibold text-foreground">Sort By</label>
                <Select
                  items={sortItems}
                  value={sortBy}
                  onValueChange={(val) => {
                    if (val === "distance" || val === "date" || val === "spots_left") {
                      setSortBy(val);
                    }
                  }}
                >
                  <SelectTrigger aria-label="Sort opportunities">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sortItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </form>

            {filtersExpanded && (
              <div className="space-y-4 border-t border-border/70 pt-4">
                <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Select
                    items={causeItems}
                    value={cause}
                    onValueChange={(val) => {
                      if (val !== null) setCause(val);
                    }}
                  >
                    <SelectTrigger aria-label="Filter by category">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {causeItems.map((item) => (
                        <SelectItem key={item.value || "all"} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    items={datePresetItems}
                    value={datePreset}
                    onValueChange={(val) => {
                      if (val === "any" || val === "today" || val === "week" || val === "month" || val === "custom") {
                        setDatePreset(val);
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Filter by date">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {datePresetItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-border bg-background/60 px-3 text-xs font-medium text-foreground sm:col-span-2 lg:col-span-2">
                    <input
                      type="checkbox"
                      checked={freeSlotsOnly}
                      onChange={(e) => setFreeSlotsOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-input accent-teal-700"
                    />
                    <span>Free slots only (exclude full drives)</span>
                  </label>
                </div>

                {datePreset === "custom" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="nearby-date-from" className="mb-1 block text-xs font-medium text-muted-foreground">
                        From Date (IST)
                      </label>
                      <Input
                        id="nearby-date-from"
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="nearby-date-to" className="mb-1 block text-xs font-medium text-muted-foreground">
                        To Date (IST)
                      </label>
                      <Input
                        id="nearby-date-to"
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {/* Multi-skill Filter */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">Filter by Skills (Multi-select)</span>
                    {selectedSkills.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedSkills([])}
                        className="text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-300"
                      >
                        Clear {selectedSkills.length} selected
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTED_SKILLS.map((sk) => {
                      const active = selectedSkills.includes(sk);
                      return (
                        <button
                          key={sk}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleSkill(sk)}
                          className={`min-h-[30px] rounded-full px-3 py-1 text-[11px] font-semibold capitalize transition ${
                            active
                              ? "bg-teal-700 text-white shadow-sm"
                              : "border border-border bg-card text-foreground/80 hover:bg-muted"
                          }`}
                        >
                          {active ? "✓ " : ""}
                          {sk.replace(/_/g, " ")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 [overflow-wrap:anywhere] dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Summary bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Showing <strong className="text-foreground">{formatIndianNumber(events.length)}</strong> of{" "}
            <strong className="text-foreground">{formatIndianNumber(totalEvents)}</strong> active opportunities near{" "}
            <strong className="text-foreground">{searchLocation.label}</strong>
          </span>
          <span className="font-mono text-[11px]">Radius: {radiusKm} km</span>
        </div>

        {/* Main Content: Map View vs List Grid */}
        {viewMode === "map" ? (
          <div className="grid min-w-0 gap-6 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-6 xl:col-span-7">
              <NearbyMap
                origin={searchLocation}
                radiusKm={radiusKm}
                events={events}
                heightClass="h-[360px] sm:h-[460px] lg:sticky lg:top-20"
              />
            </div>

            <div className="min-w-0 space-y-4 lg:col-span-6 xl:col-span-5">
              {loading ? (
                <div className="space-y-4">
                  <Skeleton className="h-64 w-full rounded-2xl" />
                  <Skeleton className="h-64 w-full rounded-2xl" />
                </div>
              ) : events.length === 0 ? (
                <EmptyState
                  icon={<Compass className="h-6 w-6" />}
                  title="No events nearby, increase radius"
                  description={`No active opportunities matched within ${radiusKm} km of ${searchLocation.label}. Try increasing the radius or clearing filters.`}
                  action={
                    <>
                      {radiusKm < 100 && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setRadiusKm((r) => Math.min(100, r + 25))}
                        >
                          Increase Radius to {Math.min(100, radiusKm + 25)} km
                        </Button>
                      )}
                      <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                        Reset Filters
                      </Button>
                    </>
                  }
                />
              ) : (
                <div className="grid min-w-0 gap-4">
                  {events.map((ev) => renderEventCard(ev))}
                </div>
              )}
            </div>
          </div>
        ) : loading ? (
          <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-80 w-full rounded-2xl" />
            <Skeleton className="h-80 w-full rounded-2xl" />
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        ) : events.length === 0 ? (
          <EmptyState
            icon={<Compass className="h-6 w-6" />}
            title="No events nearby, increase radius"
            description={`No active opportunities matched within ${radiusKm} km of ${searchLocation.label}. Try increasing the radius or clearing filters.`}
            action={
              <>
                {radiusKm < 100 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setRadiusKm((r) => Math.min(100, r + 25))}
                  >
                    Increase Radius to {Math.min(100, radiusKm + 25)} km
                  </Button>
                )}
                <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                  Reset Filters
                </Button>
              </>
            }
          />
        ) : (
          <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {events.map((ev) => renderEventCard(ev))}
          </div>
        )}

        {hasMore && !loading && (
          <div className="flex justify-center pt-2">
            <Button
              type="button"
              variant="outline"
              loading={loadingMore}
              onClick={() => void fetchNearby(searchLocation, page + 1, true)}
            >
              Load More Opportunities ({formatIndianNumber(totalEvents - events.length)} remaining)
            </Button>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
