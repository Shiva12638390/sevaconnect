export type SearchMode = "city" | "pincode" | "gps" | "default";

export interface SearchLocation {
  lat: number;
  lng: number;
  label: string;
  city: string;
  pincode: string;
  source: SearchMode;
}

export interface StructuredAddress {
  house_building: string;
  street: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  lat: number;
  lng: number;
  displayLabel: string;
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
  lucknow: { lat: 26.8467, lng: 80.9462, label: "Lucknow", city: "Lucknow", pincode: "226001" },
  chandigarh: { lat: 30.7333, lng: 76.7794, label: "Chandigarh", city: "Chandigarh", pincode: "160001" },
  bhopal: { lat: 23.2599, lng: 77.4126, label: "Bhopal", city: "Bhopal", pincode: "462001" },
  indore: { lat: 22.7196, lng: 75.8577, label: "Indore", city: "Indore", pincode: "452001" },
  patna: { lat: 25.5941, lng: 85.1376, label: "Patna", city: "Patna", pincode: "800001" },
  kochi: { lat: 9.9312, lng: 76.2673, label: "Kochi", city: "Kochi", pincode: "682001" },
  coimbatore: { lat: 11.0168, lng: 76.9558, label: "Coimbatore", city: "Coimbatore", pincode: "641001" },
  mysuru: { lat: 12.2958, lng: 76.6394, label: "Mysuru", city: "Mysuru", pincode: "570001" },
  surat: { lat: 21.1702, lng: 72.8311, label: "Surat", city: "Surat", pincode: "395001" },
  nagpur: { lat: 21.1458, lng: 79.0882, label: "Nagpur", city: "Nagpur", pincode: "440001" },
  visakhapatnam: { lat: 17.6868, lng: 83.2185, label: "Visakhapatnam", city: "Visakhapatnam", pincode: "530001" },
  bhubaneswar: { lat: 20.2961, lng: 85.8245, label: "Bhubaneswar", city: "Bhubaneswar", pincode: "751001" }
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
  "160": KNOWN_CITIES.chandigarh,
  "226": KNOWN_CITIES.lucknow,
  "302": KNOWN_CITIES.jaipur,
  "380": KNOWN_CITIES.ahmedabad,
  "395": KNOWN_CITIES.surat,
  "400": KNOWN_CITIES.mumbai,
  "411": KNOWN_CITIES.pune,
  "440": KNOWN_CITIES.nagpur,
  "452": KNOWN_CITIES.indore,
  "462": KNOWN_CITIES.bhopal,
  "500": KNOWN_CITIES.hyderabad,
  "530": KNOWN_CITIES.visakhapatnam,
  "560": KNOWN_CITIES.bengaluru,
  "570": KNOWN_CITIES.mysuru,
  "600": KNOWN_CITIES.chennai,
  "641": KNOWN_CITIES.coimbatore,
  "682": KNOWN_CITIES.kochi,
  "700": KNOWN_CITIES.kolkata,
  "751": KNOWN_CITIES.bhubaneswar,
  "800": KNOWN_CITIES.patna
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[n];
}

export function resolvePincodeCitySync(pincode: string): { city: string; lat: number; lng: number; exact: boolean } | null {
  const clean = (pincode || "").trim();
  if (!/^[1-9]\d{5}$/.test(clean)) return null;
  if (KNOWN_PINCODES[clean]) {
    const p = KNOWN_PINCODES[clean];
    return { city: p.city, lat: p.lat, lng: p.lng, exact: true };
  }
  const prefix = PINCODE_PREFIX_CITIES[clean.slice(0, 3)];
  if (prefix) {
    return { city: prefix.city, lat: prefix.lat, lng: prefix.lng, exact: false };
  }
  return null;
}

const CITY_TYPO_ALIASES: Record<string, string> = {
  banglore: "Bengaluru",
  bangaluru: "Bengaluru",
  bengluru: "Bengaluru",
  benguluru: "Bengaluru",
  bangalore: "Bengaluru",
  gurgaon: "Gurugram",
  gurgoan: "Gurugram",
  dilli: "New Delhi",
  dehli: "New Delhi",
  deli: "New Delhi",
  mubai: "Mumbai",
  bombay: "Mumbai",
  calcutta: "Kolkata",
  madras: "Chennai",
  hyderbad: "Hyderabad",
  hydrabad: "Hyderabad",
  poona: "Pune",
  ahemdabad: "Ahmedabad",
  ahmadabad: "Ahmedabad"
};

export interface CityVerificationSuggestion {
  suggestedCity: string;
  reason: "spelling" | "pincode";
  message: string;
}

export function verifyAndSuggestCity(
  cityInput: string,
  pincodeInput?: string
): CityVerificationSuggestion | null {
  const cleanCity = (cityInput || "").trim();
  const pinMatch = resolvePincodeCitySync(pincodeInput || "");
  if (!cleanCity) return null;

  const lower = cleanCity.toLowerCase();
  const canonicalCities = Array.from(new Set(Object.values(KNOWN_CITIES).map((c) => c.city)));

  if (CITY_TYPO_ALIASES[lower]) {
    const target = CITY_TYPO_ALIASES[lower];
    if (target.toLowerCase() !== lower) {
      return {
        suggestedCity: target,
        reason: "spelling",
        message: `Did you mean ${target}?`
      };
    }
  }

  // Fuzzy edit-distance spelling check against known Indian cities
  const isExactKnown = canonicalCities.some((c) => c.toLowerCase() === lower) || Boolean(KNOWN_CITIES[lower]);
  if (!isExactKnown && cleanCity.length >= 3) {
    let bestCity = "";
    let bestDist = Infinity;
    for (const candidate of canonicalCities) {
      const dist = levenshtein(lower, candidate.toLowerCase());
      const maxAllowed = candidate.length >= 7 ? 3 : 2;
      if (dist > 0 && dist <= maxAllowed && dist < bestDist) {
        bestDist = dist;
        bestCity = candidate;
      }
    }
    if (bestCity) {
      return {
        suggestedCity: bestCity,
        reason: "spelling",
        message: `Did you mean ${bestCity}?`
      };
    }
  }

  if (pinMatch) {
    const normalizedInput = KNOWN_CITIES[lower]?.city || cleanCity;
    if (normalizedInput.toLowerCase() !== pinMatch.city.toLowerCase()) {
      return {
        suggestedCity: pinMatch.city,
        reason: "pincode",
        message: `Pincode ${(pincodeInput || "").trim()} matches ${pinMatch.city}. Did you mean ${pinMatch.city}?`
      };
    }
  }

  return null;
}

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const PHOTON_BASE = "https://photon.komoot.io/api";
const CACHE_STORAGE_PREFIX = "seva_loc_cache_v1:";
const AUTOCOMPLETE_CACHE_TTL_MS = 15 * 60 * 1000;
const REVERSE_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_MEMORY_CACHE_ENTRIES = 120;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryLocationCache = new Map<string, CacheEntry<unknown>>();

export function clearLocationSearchCache(): void {
  memoryLocationCache.clear();
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(CACHE_STORAGE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function readLocationCache<T>(key: string): T | null {
  const now = Date.now();
  const mem = memoryLocationCache.get(key) as CacheEntry<T> | undefined;
  if (mem) {
    if (mem.expiresAt > now) {
      return mem.value;
    }
    memoryLocationCache.delete(key);
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(`${CACHE_STORAGE_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry<T>;
        if (parsed && parsed.expiresAt > now) {
          memoryLocationCache.set(key, parsed);
          return parsed.value;
        }
        window.localStorage.removeItem(`${CACHE_STORAGE_PREFIX}${key}`);
      }
    }
  } catch {
    // Ignore localStorage unavailability or parse issues
  }
  return null;
}

function writeLocationCache<T>(key: string, value: T, ttlMs: number): void {
  const entry: CacheEntry<T> = {
    value,
    expiresAt: Date.now() + ttlMs
  };
  if (memoryLocationCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryLocationCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryLocationCache.delete(oldestKey);
    }
  }
  memoryLocationCache.set(key, entry);
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(`${CACHE_STORAGE_PREFIX}${key}`, JSON.stringify(entry));
    }
  } catch {
    // Ignore quota or private mode storage errors
  }
}

export function isWithinIndiaBounds(lat: number, lng: number): boolean {
  return lat >= 6.5 && lat <= 37.5 && lng >= 68.0 && lng <= 97.5;
}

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
  house_number?: string;
  house_name?: string;
  building?: string;
  amenity?: string;
  office?: string;
  shop?: string;
  attraction?: string;
  public_building?: string;
  road?: string;
  pedestrian?: string;
  residential?: string;
  footway?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  state_district?: string;
  county?: string;
  suburb?: string;
  neighbourhood?: string;
  quarter?: string;
  city_district?: string;
  locality?: string;
  state?: string;
  postcode?: string;
  country_code?: string;
}

interface NominatimResult {
  lat?: string | number;
  lon?: string | number;
  name?: string;
  display_name?: string;
  address?: NominatimAddress;
}

interface PhotonProperties {
  countrycode?: string;
  country?: string;
  name?: string;
  housenumber?: string;
  street?: string;
  district?: string;
  locality?: string;
  suburb?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state?: string;
  postcode?: string;
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: PhotonProperties;
}

interface PhotonResponse {
  features?: PhotonFeature[];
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

function dedupeJoin(parts: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const val = (raw || "").trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out;
}

export function formatStructuredAddressLine(addr: Partial<StructuredAddress>): string {
  const joined = dedupeJoin([
    addr.house_building,
    addr.street,
    addr.area,
    addr.landmark,
    addr.city,
    addr.state,
    addr.pincode
  ]).join(", ");
  return joined.length > 200 ? joined.slice(0, 200).trim() : joined;
}

function buildStructuredDisplayLabel(parts: {
  house_building?: string;
  street?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  fallback?: string;
}): string {
  const compact = dedupeJoin([
    parts.house_building,
    parts.street,
    parts.area,
    parts.city,
    parts.state,
    parts.pincode
  ]);
  if (compact.length > 0) {
    return compact.slice(0, 4).join(", ");
  }
  return parts.fallback || "Selected Location";
}

function parseNominatimStructured(
  item: NominatimResult,
  lat: number,
  lng: number
): StructuredAddress {
  const addr = item.address || {};
  const houseBuilding = dedupeJoin([addr.house_number, addr.house_name, addr.building]).join(" ");
  const street = (addr.road || addr.pedestrian || addr.residential || addr.footway || "").trim();
  const area = (
    addr.suburb ||
    addr.neighbourhood ||
    addr.quarter ||
    addr.locality ||
    addr.city_district ||
    ""
  ).trim();
  const nearest = findNearestKnownPlace(lat, lng);
  const city = extractAddressCity(addr, "") || (nearest && nearest.distanceKm <= 35 ? nearest.city : "");
  const state = (addr.state || "").trim();
  const pincode =
    extractFirstPincode(addr.postcode) ||
    (nearest && nearest.distanceKm <= 20 ? nearest.pincode : "");
  const landmark = (addr.amenity || addr.attraction || addr.public_building || addr.office || addr.shop || item.name || "").trim();

  const displayLabel = buildStructuredDisplayLabel({
    house_building: houseBuilding,
    street,
    area,
    city,
    state,
    pincode,
    fallback: item.display_name || `GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`
  });

  return {
    house_building: houseBuilding,
    street,
    area,
    city,
    state,
    pincode,
    landmark: landmark && landmark.toLowerCase() !== city.toLowerCase() ? landmark : "",
    lat,
    lng,
    displayLabel
  };
}

function parsePhotonStructured(feature: PhotonFeature): StructuredAddress | null {
  const coords = feature.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const [lngRaw, latRaw] = coords;
  const lat = Number(Number(latRaw).toFixed(5));
  const lng = Number(Number(lngRaw).toFixed(5));
  if (!isValidLatLng(lat, lng) || !isWithinIndiaBounds(lat, lng)) return null;

  const props = feature.properties || {};
  if (props.countrycode && props.countrycode.toUpperCase() !== "IN") return null;
  if (!props.countrycode && props.country && props.country.toLowerCase() !== "india") return null;

  const nearest = findNearestKnownPlace(lat, lng);
  const houseBuilding = dedupeJoin([props.housenumber, props.name && !props.street ? "" : undefined]).join(" ");
  const street = (props.street || "").trim();
  const area = (props.suburb || props.locality || props.district || "").trim();
  const city = (
    props.city ||
    props.town ||
    props.village ||
    props.county ||
    (nearest && nearest.distanceKm <= 35 ? nearest.city : "")
  ).trim();
  const state = (props.state || "").trim();
  const pincode =
    extractFirstPincode(props.postcode) ||
    (nearest && nearest.distanceKm <= 15 ? nearest.pincode : "");
  const landmark =
    props.name &&
    props.name.toLowerCase() !== city.toLowerCase() &&
    props.name.toLowerCase() !== area.toLowerCase()
      ? props.name.trim()
      : "";

  const displayLabel = buildStructuredDisplayLabel({
    house_building: houseBuilding || landmark,
    street,
    area,
    city,
    state,
    pincode,
    fallback: props.name || city || "India"
  });

  return {
    house_building: houseBuilding,
    street,
    area,
    city,
    state,
    pincode,
    landmark,
    lat,
    lng,
    displayLabel
  };
}

/**
 * India-restricted location autocomplete using Photon (India bbox) with Nominatim (countrycodes=in)
 * and offline known-city/pincode fallback, backed by in-memory + localStorage caching.
 */
export async function searchIndiaLocationsAutocomplete(
  query: string,
  fetcher?: FetchLike
): Promise<StructuredAddress[]> {
  const clean = (query || "").trim();
  if (clean.length < 2) return [];

  const cacheKey = `ac:${clean.toLowerCase()}`;
  const cached = readLocationCache<StructuredAddress[]>(cacheKey);
  if (cached) return cached;

  const results: StructuredAddress[] = [];
  const seen = new Set<string>();
  const pushUnique = (item: StructuredAddress) => {
    const dedupeKey = `${item.displayLabel.toLowerCase()}|${item.pincode}|${item.lat.toFixed(3)},${item.lng.toFixed(3)}`;
    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      results.push(item);
    }
  };

  try {
    const photonParams = new URLSearchParams({
      q: clean,
      bbox: "68.1,6.5,97.4,37.1",
      limit: "6",
      lang: "en"
    });
    const payload = (await fetchJsonWithTimeout(
      `${PHOTON_BASE}/?${photonParams.toString()}`,
      fetcher
    )) as PhotonResponse | null;
    const features = Array.isArray(payload?.features) ? payload.features : [];
    for (const feature of features) {
      const parsed = parsePhotonStructured(feature);
      if (parsed) pushUnique(parsed);
    }
  } catch {
    // Fall back to Nominatim below
  }

  if (results.length === 0) {
    try {
      const nomParams = new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        limit: "6",
        countrycodes: "in",
        q: clean
      });
      const payload = await fetchJsonWithTimeout(
        `${NOMINATIM_BASE}/search?${nomParams.toString()}`,
        fetcher
      );
      const items = Array.isArray(payload) ? (payload as NominatimResult[]) : [];
      for (const item of items) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!isValidLatLng(lat, lng) || !isWithinIndiaBounds(lat, lng)) continue;
        if (item.address?.country_code && item.address.country_code.toLowerCase() !== "in") continue;
        pushUnique(
          parseNominatimStructured(item, Number(lat.toFixed(5)), Number(lng.toFixed(5)))
        );
      }
    } catch {
      // Fall back to local Indian cities/pincodes below
    }
  }

  if (results.length === 0) {
    const lower = clean.toLowerCase();
    for (const place of [...Object.values(KNOWN_PINCODES), ...Object.values(KNOWN_CITIES)]) {
      if (
        place.city.toLowerCase().includes(lower) ||
        place.label.toLowerCase().includes(lower) ||
        place.pincode.startsWith(clean)
      ) {
        const areaPart = place.label.includes(",") ? place.label.split(",")[0].trim() : "";
        pushUnique({
          house_building: "",
          street: "",
          area: areaPart,
          city: place.city,
          state: "",
          pincode: place.pincode,
          landmark: "",
          lat: place.lat,
          lng: place.lng,
          displayLabel: place.label
        });
        if (results.length >= 6) break;
      }
    }
  }

  const sliced = results.slice(0, 6);
  if (sliced.length > 0) {
    writeLocationCache(cacheKey, sliced, AUTOCOMPLETE_CACHE_TTL_MS);
  }
  return sliced;
}

/**
 * Reverse geocodes coordinates into structured Indian address fields with caching and offline fallback.
 */
export async function reverseGeocodeStructured(
  lat: number,
  lng: number,
  fetcher?: FetchLike
): Promise<StructuredAddress> {
  if (!isValidLatLng(lat, lng)) {
    throw new Error("Received invalid GPS coordinates.");
  }
  const roundedLat = Number(lat.toFixed(5));
  const roundedLng = Number(lng.toFixed(5));
  const cacheKey = `rev:${roundedLat.toFixed(4)},${roundedLng.toFixed(4)}`;
  const cached = readLocationCache<StructuredAddress>(cacheKey);
  if (cached) {
    return { ...cached, lat: roundedLat, lng: roundedLng };
  }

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
      const structured = parseNominatimStructured(payload, roundedLat, roundedLng);
      writeLocationCache(cacheKey, structured, REVERSE_CACHE_TTL_MS);
      return structured;
    }
  } catch {
    // Graceful offline fallback below
  }

  const nearest = findNearestKnownPlace(roundedLat, roundedLng);
  if (nearest && nearest.distanceKm <= 35) {
    const areaPart = nearest.label.includes(",") ? nearest.label.split(",")[0].trim() : "";
    const fallback: StructuredAddress = {
      house_building: "",
      street: "",
      area: areaPart,
      city: nearest.city,
      state: "",
      pincode: nearest.distanceKm <= 12 ? nearest.pincode : "",
      landmark: "",
      lat: roundedLat,
      lng: roundedLng,
      displayLabel: nearest.label
    };
    return fallback;
  }

  return {
    house_building: "",
    street: "",
    area: "",
    city: "",
    state: "",
    pincode: "",
    landmark: "",
    lat: roundedLat,
    lng: roundedLng,
    displayLabel: `Current Location (${roundedLat.toFixed(3)}, ${roundedLng.toFixed(3)})`
  };
}
