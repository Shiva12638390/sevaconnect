import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type L from "leaflet";
import {
  Crosshair,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Search,
  WifiOff,
  X
} from "lucide-react";
import { MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import {
  formatStructuredAddressLine,
  isValidLatLng,
  reverseGeocodeStructured,
  searchIndiaLocationsAutocomplete,
  type StructuredAddress
} from "../../lib/locationSearch";

export interface BlinkitLocationPickerProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  address?: Partial<StructuredAddress>;
  onAddressChange?: (addr: StructuredAddress) => void;
  showStructuredFields?: boolean;
  label?: string;
  className?: string;
}

export type LocationPickerMapProps = BlinkitLocationPickerProps;

type GeoBanner = {
  tone: "info" | "success" | "warning" | "error";
  text: string;
} | null;

function createEmptyStructuredAddress(
  lat: number,
  lng: number,
  seed?: Partial<StructuredAddress>
): StructuredAddress {
  return {
    house_building: seed?.house_building ?? "",
    street: seed?.street ?? "",
    area: seed?.area ?? "",
    city: seed?.city ?? "",
    state: seed?.state ?? "",
    pincode: seed?.pincode ?? "",
    landmark: seed?.landmark ?? "",
    lat,
    lng,
    displayLabel:
      seed?.displayLabel ||
      formatStructuredAddressLine(seed || {}) ||
      `Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`
  };
}

interface MapViewportControllerProps {
  lat: number;
  lng: number;
  fullscreenOpen?: boolean;
  onDragStateChange: (dragging: boolean) => void;
  onCenterSettled: (lat: number, lng: number) => void;
}

function MapViewportController({
  lat,
  lng,
  fullscreenOpen,
  onDragStateChange,
  onCenterSettled
}: MapViewportControllerProps) {
  const map = useMap();
  const programmaticRef = useRef(false);
  const draggingRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 120);
    return () => clearTimeout(timer);
  }, [map, fullscreenOpen]);

  useEffect(() => {
    if (!isValidLatLng(lat, lng) || draggingRef.current) return;
    const center = map.getCenter();
    if (Math.abs(center.lat - lat) > 0.00005 || Math.abs(center.lng - lng) > 0.00005) {
      programmaticRef.current = true;
      map.setView([lat, lng], Math.max(map.getZoom(), 14), { animate: true });
    }
  }, [lat, lng, map]);

  useMapEvents({
    movestart() {
      if (!programmaticRef.current) {
        draggingRef.current = true;
        onDragStateChange(true);
      }
    },
    moveend() {
      const wasProgrammatic = programmaticRef.current;
      programmaticRef.current = false;
      draggingRef.current = false;
      onDragStateChange(false);
      if (wasProgrammatic) return;
      const center = map.getCenter();
      const nextLat = Number(center.lat.toFixed(5));
      const nextLng = Number(center.lng.toFixed(5));
      onCenterSettled(nextLat, nextLng);
    },
    click(e: L.LeafletMouseEvent) {
      const nextLat = Number(e.latlng.lat.toFixed(5));
      const nextLng = Number(e.latlng.lng.toFixed(5));
      programmaticRef.current = true;
      map.panTo([nextLat, nextLng], { animate: true });
      onCenterSettled(nextLat, nextLng);
    }
  });

  return null;
}

function CenterPinOverlay({
  dragging,
  resolving,
  displayLabel
}: {
  dragging: boolean;
  resolving: boolean;
  displayLabel: string;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center">
      <div className="relative flex flex-col items-center">
        <div
          className={`mb-1.5 max-w-[220px] truncate rounded-full border border-slate-200/90 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 shadow-md backdrop-blur-sm transition-opacity dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100 ${
            dragging ? "opacity-90" : "opacity-95"
          }`}
        >
          {resolving
            ? "Resolving address…"
            : dragging
              ? "Release to drop pin"
              : displayLabel || "Move map to adjust pin"}
        </div>
        <div
          className={`transition-transform duration-150 ease-out ${
            dragging ? "-translate-y-2.5 scale-110" : "translate-y-0 scale-100"
          }`}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="32"
            height="42"
            viewBox="0 0 24 32"
            className="drop-shadow-lg"
            aria-hidden="true"
          >
            <path
              d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20c0-6.6-5.4-12-12-12z"
              fill="#0f766e"
              stroke="#ffffff"
              strokeWidth="2"
            />
            <circle cx="12" cy="12" r="4.5" fill="#ffffff" />
          </svg>
        </div>
        <span
          className={`mt-0.5 block h-1.5 rounded-full bg-slate-950/35 blur-[1px] transition-all duration-150 ${
            dragging ? "w-2 opacity-40" : "w-3.5 opacity-70"
          }`}
        />
      </div>
    </div>
  );
}

export function BlinkitLocationPicker({
  lat,
  lng,
  onChange,
  address,
  onAddressChange,
  showStructuredFields = true,
  label = "Pin Location on Map",
  className = ""
}: BlinkitLocationPickerProps) {
  const safeLat = isValidLatLng(lat, lng) ? Number(lat.toFixed(5)) : 28.6139;
  const safeLng = isValidLatLng(lat, lng) ? Number(lng.toFixed(5)) : 77.209;
  const searchInputId = useId();

  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [fieldsExpanded, setFieldsExpanded] = useState(showStructuredFields);
  const [dragging, setDragging] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [geoBanner, setGeoBanner] = useState<GeoBanner>(null);

  const [structured, setStructured] = useState<StructuredAddress>(() =>
    createEmptyStructuredAddress(safeLat, safeLng, address)
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<StructuredAddress[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const reverseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortSeqRef = useRef(0);
  const reverseSeqRef = useRef(0);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFieldsExpanded(showStructuredFields);
  }, [showStructuredFields]);

  useEffect(() => {
    if (!address) return;
    setStructured((prev) => ({
      ...prev,
      ...address,
      lat: safeLat,
      lng: safeLng,
      displayLabel:
        address.displayLabel ||
        formatStructuredAddressLine({ ...prev, ...address }) ||
        prev.displayLabel
    }));
  }, [
    address?.house_building,
    address?.street,
    address?.area,
    address?.city,
    address?.state,
    address?.pincode,
    address?.landmark,
    address?.displayLabel,
    safeLat,
    safeLng
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    if (!fullscreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFullscreenOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenOpen]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    return () => {
      if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const commitStructured = useCallback(
    (next: StructuredAddress) => {
      setStructured(next);
      onAddressChange?.(next);
    },
    [onAddressChange]
  );

  const scheduleReverseGeocode = useCallback(
    (nextLat: number, nextLng: number) => {
      if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
      setResolvingAddress(true);
      const seq = ++reverseSeqRef.current;

      reverseTimerRef.current = setTimeout(async () => {
        try {
          const resolved = await reverseGeocodeStructured(nextLat, nextLng);
          if (seq !== reverseSeqRef.current) return;
          setStructured((prev) => {
            const merged: StructuredAddress = {
              house_building: resolved.house_building || prev.house_building,
              street: resolved.street || "",
              area: resolved.area || "",
              city: resolved.city || prev.city,
              state: resolved.state || "",
              pincode: resolved.pincode || "",
              landmark: resolved.landmark || prev.landmark,
              lat: nextLat,
              lng: nextLng,
              displayLabel: resolved.displayLabel
            };
            onAddressChange?.(merged);
            return merged;
          });
        } catch {
          if (seq !== reverseSeqRef.current) return;
          setGeoBanner({
            tone: "warning",
            text: "Could not resolve full street address; coordinates updated."
          });
        } finally {
          if (seq === reverseSeqRef.current) {
            setResolvingAddress(false);
          }
        }
      }, 450);
    },
    [onAddressChange]
  );

  const handleMapCenterSettled = useCallback(
    (nextLat: number, nextLng: number) => {
      onChange(nextLat, nextLng);
      setStructured((prev) => ({ ...prev, lat: nextLat, lng: nextLng }));
      scheduleReverseGeocode(nextLat, nextLng);
    },
    [onChange, scheduleReverseGeocode]
  );

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    const trimmed = val.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setDropdownOpen(false);
      setSearching(false);
      return;
    }

    setSearching(true);
    const seq = ++searchAbortSeqRef.current;
    searchTimerRef.current = setTimeout(async () => {
      try {
        const items = await searchIndiaLocationsAutocomplete(trimmed);
        if (seq !== searchAbortSeqRef.current) return;
        setSuggestions(items);
        setDropdownOpen(true);
      } catch {
        if (seq !== searchAbortSeqRef.current) return;
        setSuggestions([]);
      } finally {
        if (seq === searchAbortSeqRef.current) {
          setSearching(false);
        }
      }
    }, 350);
  };

  const handleSelectSuggestion = (item: StructuredAddress) => {
    setDropdownOpen(false);
    setSearchQuery(item.displayLabel);
    setGeoBanner(null);
    onChange(item.lat, item.lng);
    commitStructured(item);
  };

  const handleUseCurrentLocation = async () => {
    setGeoBanner(null);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoBanner({
        tone: "error",
        text: "GPS geolocation is unavailable in this browser. Search or drag the pin instead."
      });
      return;
    }

    if (!navigator.onLine) {
      setGeoBanner({
        tone: "warning",
        text: "You appear offline. GPS coordinates will use local Indian city fallback."
      });
    }

    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions.query({
          name: "geolocation" as PermissionName
        });
        if (perm.state === "denied") {
          setGeoBanner({
            tone: "error",
            text: "Location permission is blocked. Allow location access in browser settings or drag the map pin."
          });
          return;
        }
      }
    } catch {
      // Permissions API unsupported on some browsers; proceed to getCurrentPosition
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5));
        const nextLng = Number(pos.coords.longitude.toFixed(5));
        onChange(nextLat, nextLng);
        try {
          const resolved = await reverseGeocodeStructured(nextLat, nextLng);
          commitStructured(resolved);
          setGeoBanner({
            tone: "success",
            text: `Location detected: ${resolved.displayLabel}`
          });
        } catch {
          setGeoBanner({
            tone: "info",
            text: `GPS coordinates captured (${nextLat}, ${nextLng}).`
          });
        } finally {
          setLocatingGps(false);
        }
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoBanner({
            tone: "error",
            text: "Location permission denied. Enable GPS permission or search an Indian locality above."
          });
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoBanner({
            tone: "warning",
            text: "GPS signal unavailable right now. Drag the map pin to your exact venue."
          });
        } else {
          setGeoBanner({
            tone: "warning",
            text: "Location lookup timed out. Try again or search your area manually."
          });
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleFieldChange = (
    field: keyof Omit<StructuredAddress, "lat" | "lng" | "displayLabel">,
    value: string
  ) => {
    setStructured((prev) => {
      const updated: StructuredAddress = {
        ...prev,
        [field]: value
      };
      const rebuilt = formatStructuredAddressLine(updated);
      if (rebuilt) {
        updated.displayLabel = rebuilt;
      }
      onAddressChange?.(updated);
      return updated;
    });
  };

  const renderSearchAndControls = (compact = false) => (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={locatingGps}
            onClick={handleUseCurrentLocation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600/30 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60 dark:border-teal-700/60 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60"
          >
            {locatingGps ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crosshair className="h-3.5 w-3.5" />
            )}
            Use my current location
          </button>
          {!fullscreenOpen ? (
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Open Fullscreen Map
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFullscreenOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Exit Fullscreen
            </button>
          )}
        </div>
      </div>

      <div ref={searchContainerRef} className="relative">
        <label htmlFor={searchInputId} className="sr-only">
          Search Indian city, locality, landmark or pincode
        </label>
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            id={searchInputId}
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (suggestions.length > 0) setDropdownOpen(true);
            }}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search area, street, landmark, or Indian pincode..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          {searching ? (
            <Loader2 className="absolute right-2.5 h-3.5 w-3.5 animate-spin text-teal-600" />
          ) : (
            searchQuery && (
              <button
                type="button"
                aria-label="Clear location search"
                onClick={() => {
                  setSearchQuery("");
                  setSuggestions([]);
                  setDropdownOpen(false);
                }}
                className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )
          )}
        </div>

        {dropdownOpen && (
          <div className="absolute left-0 right-0 top-full z-[600] mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            {suggestions.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-500">
                No matching locations found in India. Try dragging the map pin.
              </div>
            ) : (
              suggestions.map((item, idx) => (
                <button
                  key={`${item.lat}-${item.lng}-${idx}`}
                  type="button"
                  onClick={() => handleSelectSuggestion(item)}
                  className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-teal-50 dark:hover:bg-teal-950/50"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {item.displayLabel}
                    </div>
                    <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {[item.area, item.city, item.state, item.pincode].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {isOffline && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Offline mode — map tiles may be limited; Indian city/pincode fallback active.</span>
        </div>
      )}

      {geoBanner && (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-[11px] ${
            geoBanner.tone === "error"
              ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
              : geoBanner.tone === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                : geoBanner.tone === "success"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                  : "border-teal-300 bg-teal-50 text-teal-900 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
          }`}
        >
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{geoBanner.text}</span>
          <button
            type="button"
            aria-label="Dismiss location notice"
            onClick={() => setGeoBanner(null)}
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="truncate font-medium text-slate-700 dark:text-slate-300">
            {structured.displayLabel}
          </span>
          <span className="font-mono">
            {safeLat.toFixed(5)}, {safeLng.toFixed(5)}
          </span>
        </div>
      )}
    </div>
  );

  const renderStructuredFields = () => (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      <div>
        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
          House / Building / Flat
        </label>
        <input
          type="text"
          maxLength={80}
          value={structured.house_building}
          onChange={(e) => handleFieldChange("house_building", e.target.value)}
          placeholder="e.g. Seva Bhavan, 2nd Floor"
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
          Street / Road
        </label>
        <input
          type="text"
          maxLength={100}
          value={structured.street}
          onChange={(e) => handleFieldChange("street", e.target.value)}
          placeholder="e.g. MG Road"
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
          Area / Locality
        </label>
        <input
          type="text"
          maxLength={100}
          value={structured.area}
          onChange={(e) => handleFieldChange("area", e.target.value)}
          placeholder="e.g. Indiranagar"
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
          Landmark
        </label>
        <input
          type="text"
          maxLength={100}
          value={structured.landmark}
          onChange={(e) => handleFieldChange("landmark", e.target.value)}
          placeholder="e.g. Near Metro Station"
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
          City
        </label>
        <input
          type="text"
          maxLength={40}
          value={structured.city}
          onChange={(e) => handleFieldChange("city", e.target.value)}
          placeholder="e.g. Bengaluru"
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
            State
          </label>
          <input
            type="text"
            maxLength={60}
            value={structured.state}
            onChange={(e) => handleFieldChange("state", e.target.value)}
            placeholder="Karnataka"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Pincode
          </label>
          <input
            type="text"
            maxLength={6}
            inputMode="numeric"
            value={structured.pincode}
            onChange={(e) => handleFieldChange("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="560001"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className={`space-y-3 ${className}`}>
      {!fullscreenOpen && (
        <>
          {renderSearchAndControls(false)}

          <div className="relative h-60 w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <MapContainer
              center={[safeLat, safeLng]}
              zoom={14}
              scrollWheelZoom={true}
              className="h-full w-full"
            >
              <TileLayer
                attribution="&copy; OpenStreetMap"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapViewportController
                lat={safeLat}
                lng={safeLng}
                fullscreenOpen={false}
                onDragStateChange={setDragging}
                onCenterSettled={handleMapCenterSettled}
              />
            </MapContainer>
            <CenterPinOverlay
              dragging={dragging}
              resolving={resolvingAddress}
              displayLabel={structured.displayLabel}
            />
          </div>

          {!fieldsExpanded ? (
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setFieldsExpanded(true)}
                className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
              >
                + Edit structured address fields (house, street, area, state)
              </button>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Structured Address Details
                </span>
                {!showStructuredFields && (
                  <button
                    type="button"
                    onClick={() => setFieldsExpanded(false)}
                    className="text-[11px] text-slate-500 hover:underline"
                  >
                    Hide
                  </button>
                )}
              </div>
              {renderStructuredFields()}
            </div>
          )}
        </>
      )}

      {fullscreenOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Fullscreen location picker"
            className="fixed inset-0 z-[9999] flex flex-col bg-background"
          >
            <div className="border-b border-border bg-card/95 p-3 shadow-sm backdrop-blur-md">
              {renderSearchAndControls(true)}
            </div>

            <div className="relative min-h-0 flex-1">
              <MapContainer
                center={[safeLat, safeLng]}
                zoom={15}
                scrollWheelZoom={true}
                className="h-full w-full"
              >
                <TileLayer
                  attribution="&copy; OpenStreetMap"
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapViewportController
                  lat={safeLat}
                  lng={safeLng}
                  fullscreenOpen={true}
                  onDragStateChange={setDragging}
                  onCenterSettled={handleMapCenterSettled}
                />
              </MapContainer>
              <CenterPinOverlay
                dragging={dragging}
                resolving={resolvingAddress}
                displayLabel={structured.displayLabel}
              />
            </div>

            <div className="max-h-[42vh] overflow-y-auto border-t border-border bg-card/95 p-4 shadow-2xl backdrop-blur-md">
              <div className="mx-auto max-w-4xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-foreground">
                      {structured.displayLabel}
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      Lat: {safeLat.toFixed(5)} · Lng: {safeLng.toFixed(5)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFullscreenOpen(false)}
                    className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    Confirm Location
                  </button>
                </div>
                {renderStructuredFields()}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export function LocationPickerMap(props: LocationPickerMapProps) {
  return (
    <BlinkitLocationPicker
      {...props}
      showStructuredFields={props.showStructuredFields ?? Boolean(props.onAddressChange)}
    />
  );
}
