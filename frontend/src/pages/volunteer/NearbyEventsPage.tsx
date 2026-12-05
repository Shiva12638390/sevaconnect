import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Compass, LocateFixed, Navigation, Search } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { buildDirectionsUrl, NearbyMap } from "../../components/map/NearbyMap";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { useAuth } from "../../contexts/AuthContext";
import { EventItem } from "../../types";

const CAUSES = ["", "Education", "Healthcare", "Environment", "Food Security", "Women Empowerment", "Disaster Relief"];
const RADII = [5, 10, 25, 50];

export function NearbyEventsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const [lat, setLat] = useState<number | null>(user?.lat ?? null);
  const [lng, setLng] = useState<number | null>(user?.lng ?? null);
  const [cityInput, setCityInput] = useState(user?.city || "New Delhi");
  const [pincodeInput, setPincodeInput] = useState(user?.pincode || "");
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [cause, setCause] = useState("");
  const [skill, setSkill] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [openOnly, setOpenOnly] = useState(false);

  const [origin, setOrigin] = useState<{ lat: number; lng: number; label: string }>({
    lat: user?.lat ?? 28.6139,
    lng: user?.lng ?? 77.209,
    label: user?.city || "New Delhi"
  });
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchNearby = async (useCoords: boolean, overrideLat?: number, overrideLng?: number) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("radius_km", String(radiusKm));
      if (useCoords && (overrideLat ?? lat) !== null && (overrideLng ?? lng) !== null) {
        params.set("lat", String(overrideLat ?? lat));
        params.set("lng", String(overrideLng ?? lng));
      } else {
        if (pincodeInput.trim()) params.set("pincode", pincodeInput.trim());
        else if (cityInput.trim()) params.set("city", cityInput.trim());
      }
      if (cause) params.set("cause", cause);
      if (skill.trim()) params.set("skill", skill.trim().toLowerCase());
      if (dateFrom) params.set("date_from", new Date(dateFrom).toISOString());
      if (openOnly) params.set("open_spots_only", "true");

      const res = await apiFetch<{ origin: { lat: number; lng: number; label: string }; items: EventItem[] }>(
        `/events/nearby?${params.toString()}`
      );
      setOrigin(res.origin);
      setEvents(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load nearby events.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNearby(Boolean(lat !== null && lng !== null));
  }, [radiusKm, cause, openOnly]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is unavailable in this browser. Enter a city or pincode instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const gLat = Number(pos.coords.latitude.toFixed(5));
        const gLng = Number(pos.coords.longitude.toFixed(5));
        setLat(gLat);
        setLng(gLng);
        fetchNearby(true, gLat, gLng);
      },
      () => {
        setError("Location permission denied. Using manual city/pincode fallback.");
        fetchNearby(false);
      }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("nearby.title")}</h1>
          <p className="text-xs text-slate-500">
            Showing events within {radiusKm} km of <strong>{origin.label}</strong>
          </p>
        </div>

        <button
          onClick={handleUseGps}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
        >
          <LocateFixed className="h-4 w-4" />
          {t("nearby.useGps")}
        </button>
      </div>

      {/* Filters & Manual Fallback */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-6">
        <input
          value={cityInput}
          onChange={(e) => setCityInput(e.target.value)}
          placeholder="City (e.g. Mumbai)"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        />
        <input
          value={pincodeInput}
          onChange={(e) => setPincodeInput(e.target.value)}
          placeholder="Pincode (e.g. 110001)"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        />
        <select
          value={radiusKm}
          onChange={(e) => setRadiusKm(Number(e.target.value))}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          {RADII.map((r) => (
            <option key={r} value={r}>
              {t("nearby.radius")}: {r} km
            </option>
          ))}
        </select>
        <select
          value={cause}
          onChange={(e) => setCause(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          {CAUSES.map((c) => (
            <option key={c || "all"} value={c}>
              {c || `${t("nearby.cause")}: ${t("common.all")}`}
            </option>
          ))}
        </select>
        <input
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          placeholder="Skill (e.g. teaching)"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        />
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            onClick={() => fetchNearby(false)}
            className="shrink-0 rounded-xl bg-slate-900 p-2 text-white hover:bg-slate-700 dark:bg-teal-700"
            title="Search"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium sm:col-span-2">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
          {t("nearby.openSpotsOnly")}
        </label>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <NearbyMap origin={origin} radiusKm={radiusKm} events={events} />
        </div>

        <div className="space-y-3 lg:col-span-5">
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
            events.map((ev) => (
              <div
                key={ev.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/events/${ev.id}`} className="font-semibold hover:text-teal-700 dark:hover:text-teal-400">
                      {ev.title}
                    </Link>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {ev.cause} • {ev.city} ({ev.pincode})
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {typeof ev.distance_km === "number" && (
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                        {ev.distance_km} km
                      </span>
                    )}
                    <StatusBadge value={ev.status} />
                  </div>
                </div>

                <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>

                <div className="mt-3 flex flex-wrap gap-1">
                  {ev.required_skills.map((s) => (
                    <span key={s} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] dark:bg-slate-800">
                      {s.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                  <span>
                    <strong>{ev.open_spots}</strong> {t("nearby.spotsLeft")} • {new Date(ev.start_at).toLocaleDateString()}
                  </span>
                  <div className="flex gap-2">
                    {ev.lat !== null && ev.lng !== null && (
                      <a
                        href={buildDirectionsUrl(ev.lat, ev.lng, origin)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        <Navigation className="h-3 w-3" /> {t("nearby.getDirections")}
                      </a>
                    )}
                    <Link
                      to={`/events/${ev.id}`}
                      className="rounded-lg bg-teal-700 px-3 py-1 font-semibold text-white hover:bg-teal-800"
                    >
                      Open
                    </Link>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
