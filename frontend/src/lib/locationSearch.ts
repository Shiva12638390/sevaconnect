export type SearchMode = "city" | "pincode" | "gps" | "default";

export interface SearchLocation {
  lat: number;
  lng: number;
  label: string;
  city: string;
  pincode: string;
  source: SearchMode;
}

export interface UserLocationSeed {
  lat?: number | null;
  lng?: number | null;
  city?: string | null;
  pincode?: string | null;
}

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

export const DEFAULT_SEARCH_LOCATION: SearchLocation = {
  lat: 28.6139,
  lng: 77.209,
  label: "New Delhi",
  city: "New Delhi",
  pincode: "110001",
  source: "default"
};

interface KnownPlace {
  lat: number;
  lng: number;
  label: string;
  city: string;
  pincode: string;
}

export const KNOWN_CITIES: Record<string, KnownPlace> = {
  "new delhi": { lat: 28.6139, lng: 77.209, label: "New Delhi", city: "New Delhi", pincode: "110001" },
  delhi: { lat: 28.6139, lng: 77.209, label: "New Delhi", city: "New Delhi", pincode: "110001" },
  gurugram: { lat: 28.4595, lng: 77.0266, label: "Gurugram", city: "Gurugram", pincode: "122001" },
  gurgaon: { lat: 28.4595, lng: 77.0266, label: "Gurugram", city: "Gurugram", pincode: "122001" },
  noida: { lat: 28.5355, lng: 77.391, label: "Noida", city: "Noida", pincode: "201301" },
  faridabad: { lat: 28.4089, lng: 77.3178, label: "Faridabad", city: "Faridabad", pincode: "121001" },
  ghaziabad: { lat: 28.6692, lng: 77.4538, label: "Ghaziabad", city: "Ghaziabad", pincode: "201001" },
  mumbai: { lat: 19.076, lng: 72.8777, label: "Mumbai", city: "Mumbai", pincode: "400001" },
  thane: { lat: 19.2183, lng: 72.9781, label: "Thane", city: "Thane", pincode: "400601" },
  "navi mumbai": { lat: 19.033, lng: 73.0297, label: "Navi Mumbai", city: "Navi Mumbai", pincode: "400703" },
  pune: { lat: 18.5204, lng: 73.8567, label: "Pune", city: "Pune", pincode: "411001" },
  bengaluru: { lat: 12.9716, lng: 77.5946, label: "Bengaluru", city: "Bengaluru", pincode: "560001" },
  bangalore: { lat: 12.9716, lng: 77.5946, label: "Bengaluru", city: "Bengaluru", pincode: "560001" },
  hyderabad: { lat: 17.385, lng: 78.4867, label: "Hyderabad", city: "Hyderabad", pincode: "500001" },
  chennai: { lat: 13.0827, lng: 80.2707, label: "Chennai", city: "Chennai", pincode: "600001" },
  kolkata: { lat: 22.5726, lng: 88.3639, label: "Kolkata", city: "Kolkata", pincode: "700001" },
  jaipur: { lat: 26.9124, lng: 75.7873, label: "Jaipur", city: "Jaipur", pincode: "302001" },
  ahmedabad: { lat: 23.0225, lng: 72.5714, label: "Ahmedabad", city: "Ahmedabad", pincode: "380001" },
  lucknow: { lat: 26.8467, lng: 80.9462, label: "Lucknow", city: "Lucknow", pincode: "226001" }
};

export const KNOWN_PINCODES: Record<string, KnownPlace> = {
  "110001": { lat: 28.6289, lng: 77.2195, label: "New Delhi", city: "New Delhi", pincode: "110001" },
  "110016": { lat: 28.5494, lng: 77.2001, label: "New Delhi", city: "New Delhi", pincode: "110016" },
  "110024": { lat: 28.5677, lng: 77.2433, label: "New Delhi", city: "New Delhi", pincode: "110024" },
  "110075": { lat: 28.5921, lng: 77.046, label: "Dwarka, New Delhi", city: "New Delhi", pincode: "110075" },
  "122001": { lat: 28.4595, lng: 77.0266, label: "Gurugram", city: "Gurugram", pincode: "122001" },
  "122002": { lat: 28.4817, lng: 77.0906, label: "Gurugram", city: "Gurugram", pincode: "122002" },
  "201301": { lat: 28.57, lng: 77.32, label: "Noida", city: "Noida", pincode: "201301" },
  "201309": { lat: 28.6095, lng: 77.3645, label: "Noida", city: "Noida", pincode: "201309" },
  "121001": { lat: 28.4089, lng: 77.3178, label: "Faridabad", city: "Faridabad", pincode: "121001" },
  "400001": { lat: 18.9388, lng: 72.8354, label: "Mumbai", city: "Mumbai", pincode: "400001" },
  "400050": { lat: 19.0596, lng: 72.8295, label: "Bandra, Mumbai", city: "Mumbai", pincode: "400050" },
  "400070": { lat: 19.0728, lng: 72.8826, label: "Kurla, Mumbai", city: "Mumbai", pincode: "400070" },
  "400601": { lat: 19.2183, lng: 72.9781, label: "Thane", city: "Thane", pincode: "400601" },
  "411001": { lat: 18.5204, lng: 73.8567, label: "Pune", city: "Pune", pincode: "411001" },
  "560001": { lat: 12.9716, lng: 77.5946, label: "Bengaluru", city: "Bengaluru", pincode: "560001" },
  "560034": { lat: 12.9279, lng: 77.6271, label: "Koramangala, Bengaluru", city: "Bengaluru", pincode: "560034" },
  "560077": { lat: 13.0623, lng: 77.6416, label: "Bengaluru", city: "Bengaluru", pincode: "560077" },
  "560100": { lat: 12.8452, lng: 77.6602, label: "Electronic City, Bengaluru", city: "Bengaluru", pincode: "560100" },
  "500001": { lat: 17.385, lng: 78.4867, label: "Hyderabad", city: "Hyderabad", pincode: "500001" },
  "600001": { lat: 13.0827, lng: 80.2707, label: "Chennai", city: "Chennai", pincode: "600001" },
  "700001": { lat: 22.5726, lng: 88.3639, label: "Kolkata", city: "Kolkata", pincode: "700001" },
  "302001": { lat: 26.9124, lng: 75.7873, label: "Jaipur", city: "Jaipur", pincode: "302001" },
  "380001": { lat: 23.0225, lng: 72.5714, label: "Ahmedabad", city: "Ahmedabad", pincode: "380001" },
  "226001": { lat: 26.8467, lng: 80.9462, label: "Lucknow", city: "Lucknow", pincode: "226001" }
};

const PINCODE_PREFIX_CITIES: Record<string, KnownPlace> = {
  "110": KNOWN_CITIES["new delhi"],
  "122": KNOWN_CITIES.gurugram,
  "201": KNOWN_CITIES.noida,
  "121": KNOWN_CITIES.faridabad,
  "400": KNOWN_CITIES.mumbai,
  "411": KNOWN_CITIES.pune,
  "560": KNOWN_CITIES.bengaluru,
  "500": KNOWN_CITIES.hyderabad,
  "600": KNOWN_CITIES.chennai,
  "700": KNOWN_CITIES.kolkata,
  "302": KNOWN_CITIES.jaipur,
  "380": KNOWN_CITIES.ahmedabad,
  "226": KNOWN_CITIES.lucknow
};

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";

export function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Converts a GeoJSON [lng, lat] point coordinate tuple into Leaflet's [lat, lng] order.
 */
export function geoJsonPointToLatLng(coordinates: readonly [number, number]): [number, number] {
  const [lng, lat] = coordinates;
  return [lat, lng];
}

/**
 * Converts a Leaflet [lat, lng] coordinate pair into GeoJSON Point [lng, lat] order.
 */
export function latLngToGeoJsonCoordinates(lat: number, lng: number): [number, number] {
  return [lng, lat];
}

/**
 * Computes southwest and northeast [lat, lng] bounds enclosing a search circle of radiusKm.
 */
export function computeRadiusCircleBounds(
  lat: number,
  lng: number,
  radiusKm: number
): [[number, number], [number, number]] {
  const safeRadius = Math.max(1, radiusKm);
  const latDelta = safeRadius / 111.32;
  const cosLat = Math.max(0.15, Math.abs(Math.cos((lat * Math.PI) / 180)));
  const lngDelta = safeRadius / (111.32 * cosLat);
  return [
    [Math.max(-90, lat - latDelta), lng - lngDelta],
    [Math.min(90, lat + latDelta), lng + lngDelta]
  ];
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function defaultFetcher(): FetchLike | null {
  if (typeof globalThis.fetch !== "function") return null;
  return (input, init) => globalThis.fetch(input, init);
}

async function fetchJsonWithTimeout(url: string, fetcher?: FetchLike): Promise<unknown> {
  const fn = fetcher ?? defaultFetcher();
  if (!fn) throw new Error("Network geocoding unavailable");
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer =
    controller && typeof setTimeout === "function"
      ? setTimeout(() => controller.abort(), 3500)
      : null;
  try {
    const res = await fn(url, {
      headers: { Accept: "application/json" },
      signal: controller?.signal
    });
    if (!res.ok) throw new Error("Geocoding service unavailable");
    return await res.json();
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  state_district?: string;
  county?: string;
  suburb?: string;
  neighbourhood?: string;
  postcode?: string;
}

interface NominatimResult {
  lat?: string | number;
  lon?: string | number;
  display_name?: string;
  address?: NominatimAddress;
}

function extractAddressCity(addr?: NominatimAddress, fallbackCity = ""): string {
  if (!addr) return fallbackCity;
  return (
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.state_district ||
    addr.county ||
    fallbackCity
  );
}

function extractFirstPincode(raw?: string): string {
  if (!raw) return "";
  const match = raw.match(/\b\d{6}\b/);
  return match ? match[0] : "";
}

function findNearestKnownPlace(lat: number, lng: number): (KnownPlace & { distanceKm: number }) | null {
  const candidates = [...Object.values(KNOWN_PINCODES), ...Object.values(KNOWN_CITIES)];
  let best: (KnownPlace & { distanceKm: number }) | null = null;
  for (const place of candidates) {
    const dist = haversineDistanceKm(lat, lng, place.lat, place.lng);
    if (!best || dist < best.distanceKm) {
      best = { ...place, distanceKm: dist };
    }
  }
  return best;
}

export function buildInitialSearchLocation(user?: UserLocationSeed | null): SearchLocation {
  if (!user) return DEFAULT_SEARCH_LOCATION;
  const cleanPin = user.pincode?.trim() || "";
  const cleanCity = user.city?.trim() || "";

  if (cleanPin && KNOWN_PINCODES[cleanPin] && !isValidLatLng(user.lat, user.lng)) {
    return { ...KNOWN_PINCODES[cleanPin], source: "default" };
  }

  if (isValidLatLng(user.lat, user.lng)) {
    const lat = Number(user.lat);
    const lng = Number(user.lng);
    const pinMatch = cleanPin ? KNOWN_PINCODES[cleanPin] : undefined;
    const cityKey = cleanCity.toLowerCase();
    const cityMatch = cityKey ? KNOWN_CITIES[cityKey] : undefined;
    const resolvedCity = cleanCity || pinMatch?.city || cityMatch?.city || "Current Location";
    const resolvedPin = cleanPin || cityMatch?.pincode || "";
    return {
      lat,
      lng,
      label: resolvedCity,
      city: resolvedCity,
      pincode: resolvedPin,
      source: "default"
    };
  }

  if (cleanCity) {
    const cityMatch = KNOWN_CITIES[cleanCity.toLowerCase()];
    if (cityMatch) {
      return {
        ...cityMatch,
        pincode: cleanPin || cityMatch.pincode,
        source: "default"
      };
    }
  }

  return DEFAULT_SEARCH_LOCATION;
}

export async function geocodeCity(cityQuery: string, fetcher?: FetchLike): Promise<SearchLocation> {
  const clean = cityQuery.trim();
  if (clean.length < 2 || /^\d+$/.test(clean)) {
    throw new Error("Please enter a valid city name.");
  }

  const lower = clean.toLowerCase();
  if (KNOWN_CITIES[lower]) {
    return { ...KNOWN_CITIES[lower], source: "city" };
  }
  for (const [key, place] of Object.entries(KNOWN_CITIES)) {
    if (lower === key || (lower.length >= 4 && (key.includes(lower) || lower.includes(key)))) {
      return { ...place, source: "city" };
    }
  }

  const query = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    limit: "1",
    countrycodes: "in",
    city: clean
  });
  try {
    const payload = await fetchJsonWithTimeout(`${NOMINATIM_BASE}/search?${query.toString()}`, fetcher);
    const items = Array.isArray(payload) ? (payload as NominatimResult[]) : [];
    const first = items[0];
    if (first) {
      const lat = Number(first.lat);
      const lng = Number(first.lon);
      if (isValidLatLng(lat, lng)) {
        const city = extractAddressCity(first.address, clean) || clean;
        const nearest = findNearestKnownPlace(lat, lng);
        const pincode =
          extractFirstPincode(first.address?.postcode) ||
          (nearest && nearest.distanceKm <= 15 ? nearest.pincode : "");
        return {
          lat: Number(lat.toFixed(5)),
          lng: Number(lng.toFixed(5)),
          label: city,
          city,
          pincode,
          source: "city"
        };
      }
    }
  } catch {
    // Fall through to explicit error below so previous location is preserved
  }

  throw new Error(`Could not find location for city "${clean}". Keeping the previous search area.`);
}

export async function geocodePincode(pincodeQuery: string, fetcher?: FetchLike): Promise<SearchLocation> {
  const cleanPin = pincodeQuery.trim();
  if (!/^\d{6}$/.test(cleanPin) || cleanPin.startsWith("0") || cleanPin.startsWith("9")) {
    throw new Error(`Invalid 6-digit Indian pincode "${cleanPin || pincodeQuery}". Keeping the previous search area.`);
  }

  if (KNOWN_PINCODES[cleanPin]) {
    return { ...KNOWN_PINCODES[cleanPin], source: "pincode" };
  }

  const prefixFallback = PINCODE_PREFIX_CITIES[cleanPin.slice(0, 3)];
  const query = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    limit: "1",
    countrycodes: "in",
    postalcode: cleanPin
  });

  try {
    const payload = await fetchJsonWithTimeout(`${NOMINATIM_BASE}/search?${query.toString()}`, fetcher);
    const items = Array.isArray(payload) ? (payload as NominatimResult[]) : [];
    const first = items[0];
    if (first) {
      const lat = Number(first.lat);
      const lng = Number(first.lon);
      if (isValidLatLng(lat, lng)) {
        const city = extractAddressCity(first.address, prefixFallback?.city || "");
        const locality = first.address?.suburb || first.address?.neighbourhood || "";
        const label =
          locality && city && locality.toLowerCase() !== city.toLowerCase()
            ? `${locality}, ${city}`
            : city || `Pincode ${cleanPin}`;
        return {
          lat: Number(lat.toFixed(5)),
          lng: Number(lng.toFixed(5)),
          label,
          city: city || prefixFallback?.city || "",
          pincode: cleanPin,
          source: "pincode"
        };
      }
    }
  } catch {
    // Only use verified regional prefix fallback when offline/rate-limited for known metros
  }

  if (prefixFallback) {
    return {
      ...prefixFallback,
      pincode: cleanPin,
      source: "pincode"
    };
  }

  throw new Error(`Could not find location for pincode "${cleanPin}". Keeping the previous search area.`);
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number,
  fetcher?: FetchLike
): Promise<SearchLocation> {
  if (!isValidLatLng(lat, lng)) {
    throw new Error("Received invalid GPS coordinates.");
  }
  const roundedLat = Number(lat.toFixed(5));
  const roundedLng = Number(lng.toFixed(5));

  const query = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    lat: String(roundedLat),
    lon: String(roundedLng)
  });

  try {
    const payload = (await fetchJsonWithTimeout(
      `${NOMINATIM_BASE}/reverse?${query.toString()}`,
      fetcher
    )) as NominatimResult | null;
    if (payload && payload.address) {
      const city = extractAddressCity(payload.address, "");
      const pincode = extractFirstPincode(payload.address.postcode);
      const locality = payload.address.suburb || payload.address.neighbourhood || "";
      const nearest = findNearestKnownPlace(roundedLat, roundedLng);
      const resolvedCity = city || (nearest && nearest.distanceKm <= 35 ? nearest.city : "");
      const resolvedPin = pincode || (nearest && nearest.distanceKm <= 20 ? nearest.pincode : "");
      const label =
        locality && resolvedCity && locality.toLowerCase() !== resolvedCity.toLowerCase()
          ? `${locality}, ${resolvedCity}`
          : resolvedCity || `GPS (${roundedLat.toFixed(3)}, ${roundedLng.toFixed(3)})`;
      return {
        lat: roundedLat,
        lng: roundedLng,
        label,
        city: resolvedCity,
        pincode: resolvedPin,
        source: "gps"
      };
    }
  } catch {
    // Offline fallback uses closest known Indian metro within 35 km
  }

  const nearest = findNearestKnownPlace(roundedLat, roundedLng);
  if (nearest && nearest.distanceKm <= 35) {
    return {
      lat: roundedLat,
      lng: roundedLng,
      label: nearest.label,
      city: nearest.city,
      pincode: nearest.distanceKm <= 12 ? nearest.pincode : "",
      source: "gps"
    };
  }

  return {
    lat: roundedLat,
    lng: roundedLng,
    label: `Current Location (${roundedLat.toFixed(3)}, ${roundedLng.toFixed(3)})`,
    city: "",
    pincode: "",
    source: "gps"
  };
}

export async function resolveManualLocation(options: {
  cityInput: string;
  pincodeInput: string;
  preferredField: "city" | "pincode" | null;
  fetcher?: FetchLike;
}): Promise<SearchLocation> {
  const cleanCity = options.cityInput.trim();
  const cleanPin = options.pincodeInput.trim();

  if (options.preferredField === "city" && cleanCity) {
    return geocodeCity(cleanCity, options.fetcher);
  }
  if (options.preferredField === "pincode" && cleanPin) {
    return geocodePincode(cleanPin, options.fetcher);
  }
  if (cleanPin) {
    return geocodePincode(cleanPin, options.fetcher);
  }
  if (cleanCity) {
    return geocodeCity(cleanCity, options.fetcher);
  }
  throw new Error("Enter a city name or 6-digit pincode to search.");
}
