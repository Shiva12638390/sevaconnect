import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Calendar, Compass, LocateFixed, MapPin, Navigation, Search, Users } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { buildDirectionsUrl, NearbyMap } from "../../components/map/NearbyMap";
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
import { useAuth } from "../../contexts/AuthContext";
import { formatDistanceKm, formatIndianDate, formatIndianNumber, pluralize } from "../../lib/formatters";
import {
  buildInitialSearchLocation,
  resolveManualLocation,
  reverseGeocodeCoords,
  SearchLocation
} from "../../lib/locationSearch";
import { EventItem } from "../../types";

const CAUSES = ["", "Education", "Healthcare", "Environment", "Food Security", "Women Empowerment", "Disaster Relief"];
const RADII = [5, 10, 25, 50];

export function NearbyEventsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  // Single source of truth for active search location (map, subtitle, and synced fields)
  const [searchLocation, setSearchLocation] = useState<SearchLocation>(() => buildInitialSearchLocation(user));
  const [cityInput, setCityInput] = useState(searchLocation.city);
  const [pincodeInput, setPincodeInput] = useState(searchLocation.pincode);
  const [dirtyField, setDirtyField] = useState<"city" | "pincode" | null>(null);
  const userCommittedSearchRef = useRef(false);
  const lastFetchedKeyRef = useRef("");
  const filtersRef = useRef({ skill: "", dateFrom: "" });

  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [cause, setCause] = useState("");
  const [skill, setSkill] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [openOnly, setOpenOnly] = useState(false);

  filtersRef.current = { skill, dateFrom };

  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const radiusItems = useMemo(
    () =>
      RADII.map((r) => ({
        value: String(r),
        label: `${t("nearby.radius")}: ${r} km`
      })),
    [t]
  );

  const causeItems = useMemo(
    () =>
      CAUSES.map((c) => ({
        value: c,
        label: c || `${t("nearby.cause")}: ${t("common.all")}`
      })),
    [t]
  );

  const fetchForLocation = useCallback(
    async (loc: SearchLocation, commitLocation: boolean, force = false) => {
      const activeSkill = filtersRef.current.skill.trim().toLowerCase();
      const activeDate = filtersRef.current.dateFrom;
      const reqKey = `${loc.lat}|${loc.lng}|${radiusKm}|${cause}|${activeSkill}|${activeDate}|${openOnly}`;
      if (!force && lastFetchedKeyRef.current === reqKey) return;
      lastFetchedKeyRef.current = reqKey;

      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        params.set("radius_km", String(radiusKm));
        params.set("lat", String(loc.lat));
        params.set("lng", String(loc.lng));
        if (cause) params.set("cause", cause);
        if (activeSkill) params.set("skill", activeSkill);
        if (activeDate) params.set("date_from", new Date(activeDate).toISOString());
        if (openOnly) params.set("open_spots_only", "true");

        const res = await apiFetch<{ items: EventItem[] }>(`/events/nearby?${params.toString()}`);
        setEvents(res.items);
        if (commitLocation) {
          setSearchLocation(loc);
          setCityInput(loc.city);
          setPincodeInput(loc.pincode);
          setDirtyField(null);
        }
      } catch (err) {
        lastFetchedKeyRef.current = "";
        setError(err instanceof ApiError ? err.message : "Failed to load nearby events.");
      } finally {
        setLoading(false);
      }
    },
    [radiusKm, cause, openOnly]
  );

  // Sync with profile if user resolves asynchronously before user performs a manual search
  useEffect(() => {
    if (!user || userCommittedSearchRef.current) return;
    const nextInit = buildInitialSearchLocation(user);
    setSearchLocation(nextInit);
    setCityInput(nextInit.city);
    setPincodeInput(nextInit.pincode);
    setDirtyField(null);
    fetchForLocation(nextInit, false);
  }, [user?.id, user?.lat, user?.lng, user?.city, user?.pincode, fetchForLocation]);

  useEffect(() => {
    fetchForLocation(searchLocation, false);
  }, [radiusKm, cause, openOnly, fetchForLocation]);

  const handleManualSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError("");
    const cityChanged = dirtyField === "city" || cityInput.trim() !== searchLocation.city.trim();
    const pinChanged = dirtyField === "pincode" || pincodeInput.trim() !== searchLocation.pincode.trim();
    if (!cityChanged && !pinChanged) {
      // Only secondary filters (skill / date) changed — re-fetch around current valid searchLocation
      await fetchForLocation(searchLocation, false, true);
      return;
    }

    setLoading(true);
    try {
      const resolved = await resolveManualLocation({
        cityInput,
        pincodeInput,
        preferredField: dirtyField
      });
      userCommittedSearchRef.current = true;
      await fetchForLocation(resolved, true, true);
    } catch (err) {
      setLoading(false);
      // Keep the previous valid searchLocation (label, coordinates, map & results) intact
      setError(err instanceof Error ? err.message : "Geocoding failed. Keeping previous location.");
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is unavailable in this browser. Keeping previous location.");
      return;
    }
    setLoading(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resolved = await reverseGeocodeCoords(pos.coords.latitude, pos.coords.longitude);
          userCommittedSearchRef.current = true;
          await fetchForLocation(resolved, true, true);
        } catch (err) {
          setLoading(false);
          setError(err instanceof Error ? err.message : "Failed to resolve GPS location. Keeping previous location.");
        }
      },
      () => {
        setLoading(false);
        // Preserve previous valid searchLocation when GPS permission is denied
        setError("Location permission denied. Keeping previous search location.");
      }
    );
  };

  return (
    <PageTransition>
      <div className="min-w-0 space-y-5">
        <PageHeader
          eyebrow="Hyperlocal Discovery"
          title={t("nearby.title")}
          subtitle={`Showing events within ${radiusKm} km of ${searchLocation.label}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/events"
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-card px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Directory View
              </Link>
              <Button type="button" onClick={handleUseGps} loading={loading} className="shrink-0">
                <LocateFixed className="h-4 w-4 shrink-0" />
                {t("nearby.useGps")}
              </Button>
            </div>
          }
        />

        {/* Filters & Manual Geocoded Search */}
        <Card>
          <CardContent className="p-4">
            <form
              onSubmit={handleManualSearch}
              className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-6"
            >
              <Input
                aria-label="Search city"
                value={cityInput}
                onChange={(e) => {
                  setCityInput(e.target.value);
                  setDirtyField("city");
                }}
                placeholder="City (e.g. Mumbai)"
              />
              <Input
                aria-label="Search pincode"
                value={pincodeInput}
                onChange={(e) => {
                  setPincodeInput(e.target.value);
                  setDirtyField("pincode");
                }}
                placeholder="Pincode (e.g. 560077)"
              />

              <Select
                items={radiusItems}
                value={String(radiusKm)}
                onValueChange={(val) => {
                  if (val !== null) setRadiusKm(Number(val));
                }}
              >
                <SelectTrigger aria-label={t("nearby.radius")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {radiusItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                items={causeItems}
                value={cause}
                onValueChange={(val) => {
                  if (val !== null) setCause(val);
                }}
              >
                <SelectTrigger aria-label={t("nearby.cause")}>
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

              <Input
                aria-label="Filter by skill"
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="Skill (e.g. teaching)"
              />

              <div className="flex min-w-0 items-center gap-2">
                <Input
                  aria-label="Filter from date"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="min-w-0 flex-1"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={loading}
                  title="Search"
                  aria-label="Search nearby events"
                  className="h-10 w-10 shrink-0"
                >
                  <Search className="h-4 w-4" />
                </Button>
              </div>

              <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={openOnly}
                  onChange={(e) => setOpenOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span className="[overflow-wrap:anywhere]">{t("nearby.openSpotsOnly")}</span>
              </label>
            </form>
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

        <div className="grid min-w-0 gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <NearbyMap origin={searchLocation} radiusKm={radiusKm} events={events} />
          </div>

          <div className="min-w-0 space-y-3 lg:col-span-5">
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-44 w-full rounded-2xl" />
                <Skeleton className="h-44 w-full rounded-2xl" />
                <Skeleton className="h-44 w-full rounded-2xl" />
              </div>
            ) : events.length === 0 ? (
              <EmptyState
                icon={<Compass className="h-5 w-5" />}
                title={t("nearby.noEvents")}
                description="Try increasing the radius or entering a nearby city or pincode."
              />
            ) : (
              <StaggerList className="min-w-0 space-y-3">
                {events.map((ev) => {
                  const locationLine = `${ev.city}${ev.pincode ? ` (${ev.pincode})` : ""}`;
                  return (
                    <StaggerItem key={ev.id} className="min-w-0">
                      <Card className="flex min-w-0 flex-col justify-between overflow-hidden transition-shadow hover:shadow-md">
                        <CardContent className="p-4">
                          <div className="min-w-0">
                            <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <CauseBadge cause={ev.cause} size="sm" />
                                <StatusBadge value={ev.status} />
                              </div>
                              {typeof ev.distance_km === "number" && (
                                <span className="shrink-0 whitespace-nowrap rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                                  {formatDistanceKm(ev.distance_km)}
                                </span>
                              )}
                            </div>

                            <Link
                              to={`/events/${ev.id}`}
                              title={ev.title}
                              className="mt-2.5 block text-sm font-bold text-slate-900 line-clamp-2 [overflow-wrap:anywhere] hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400"
                            >
                              {ev.title}
                            </Link>

                            <div
                              title={locationLine}
                              className="mt-1 flex min-w-0 items-center gap-1 text-xs text-slate-500 dark:text-slate-400"
                            >
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                              <span className="truncate">{locationLine}</span>
                            </div>

                            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                              {ev.description}
                            </p>

                            {ev.required_skills.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-1">
                                {ev.required_skills.map((s) => (
                                  <span
                                    key={s}
                                    className="max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                  >
                                    {s.replace(/_/g, " ")}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                            <div className="min-w-0 flex-1 space-y-0.5 text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                              <div className="flex items-center gap-1 font-medium text-slate-800 dark:text-slate-100">
                                <Users className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                                <span>
                                  <strong>{formatIndianNumber(ev.open_spots)}</strong>{" "}
                                  {ev.open_spots === 1 ? pluralize(ev.open_spots, "spot") + " left" : t("nearby.spotsLeft")}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span>{formatIndianDate(ev.start_at)}</span>
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              {ev.lat !== null && ev.lng !== null && (
                                <a
                                  href={buildDirectionsUrl(ev.lat, ev.lng, searchLocation)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  <Navigation className="h-3 w-3" /> {t("nearby.getDirections")}
                                </a>
                              )}
                              <Link
                                to={`/events/${ev.id}`}
                                className="inline-flex h-8 shrink-0 items-center rounded-xl bg-teal-700 px-3 text-xs font-semibold text-white transition hover:bg-teal-800"
                              >
                                Open
                              </Link>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </StaggerItem>
                  );
                })}
              </StaggerList>
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
