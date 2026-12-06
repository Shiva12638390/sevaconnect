import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Compass, LocateFixed, Navigation, Search } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { buildDirectionsUrl, NearbyMap } from "../../components/map/NearbyMap";
import { StatusBadge } from "../../components/shared/StatusBadge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "../../components/ui/select";
import { useAuth } from "../../contexts/AuthContext";
import { formatIndianDate } from "../../lib/formatters";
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
    <div className="min-w-0 space-y-5">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold [overflow-wrap:anywhere]">{t("nearby.title")}</h1>
          <p className="mt-0.5 text-xs text-slate-500 [overflow-wrap:anywhere]" title={searchLocation.label}>
            Showing events within {radiusKm} km of <strong>{searchLocation.label}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleUseGps}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
        >
          <LocateFixed className="h-4 w-4 shrink-0" />
          {t("nearby.useGps")}
        </button>
      </div>

      {/* Filters & Manual Geocoded Search */}
      <form
        onSubmit={handleManualSearch}
        className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-6"
      >
        <input
          aria-label="Search city"
          value={cityInput}
          onChange={(e) => {
            setCityInput(e.target.value);
            setDirtyField("city");
          }}
          placeholder="City (e.g. Mumbai)"
          className="h-10 min-w-0 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow] focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <input
          aria-label="Search pincode"
          value={pincodeInput}
          onChange={(e) => {
            setPincodeInput(e.target.value);
            setDirtyField("pincode");
          }}
          placeholder="Pincode (e.g. 560077)"
          className="h-10 min-w-0 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow] focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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

        <input
          aria-label="Filter by skill"
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          placeholder="Skill (e.g. teaching)"
          className="h-10 min-w-0 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow] focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />

        <div className="flex min-w-0 items-center gap-2">
          <input
            aria-label="Filter from date"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow] focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm hover:bg-slate-700 dark:bg-teal-700 dark:hover:bg-teal-600"
            title="Search"
            aria-label="Search nearby events"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>

        <label className="flex min-w-0 items-center gap-2 text-xs font-medium sm:col-span-2">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
          <span className="[overflow-wrap:anywhere]">{t("nearby.openSpotsOnly")}</span>
        </label>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 [overflow-wrap:anywhere] dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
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
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              {t("common.loading")}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <Compass className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              {t("nearby.noEvents")}
            </div>
          ) : (
            events.map((ev) => {
              const locationLine = `${ev.cause} • ${ev.city}${ev.pincode ? ` (${ev.pincode})` : ""}`;
              return (
                <div
                  key={ev.id}
                  className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/events/${ev.id}`}
                          title={ev.title}
                          className="block font-semibold line-clamp-2 [overflow-wrap:anywhere] hover:text-teal-700 dark:hover:text-teal-400"
                        >
                          {ev.title}
                        </Link>
                        <div
                          title={locationLine}
                          className="mt-0.5 truncate text-xs text-slate-500"
                        >
                          {locationLine}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {typeof ev.distance_km === "number" && (
                          <span className="shrink-0 whitespace-nowrap rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                            {ev.distance_km} km
                          </span>
                        )}
                        <StatusBadge value={ev.status} />
                      </div>
                    </div>

                    <p className="mt-2 line-clamp-2 text-xs text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
                      {ev.description}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1">
                      {ev.required_skills.map((s) => (
                        <span
                          key={s}
                          className="max-w-full truncate rounded bg-slate-100 px-2 py-0.5 text-[11px] dark:bg-slate-800"
                        >
                          {s.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <strong>{ev.open_spots}</strong> {t("nearby.spotsLeft")} •{" "}
                      {formatIndianDate(ev.start_at)}
                    </span>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {ev.lat !== null && ev.lng !== null && (
                        <a
                          href={buildDirectionsUrl(ev.lat, ev.lng, searchLocation)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <Navigation className="h-3 w-3" /> {t("nearby.getDirections")}
                        </a>
                      )}
                      <Link
                        to={`/events/${ev.id}`}
                        className="shrink-0 rounded-lg bg-teal-700 px-3 py-1.5 font-semibold text-white hover:bg-teal-800"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
