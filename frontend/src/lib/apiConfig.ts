export function resolveApiBase(rawValue?: string): string {
  const cleaned = (rawValue || "").trim().replace(/\/+$/, "");
  if (!cleaned || cleaned === "/api") {
    return "/api";
  }
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned.toLowerCase().endsWith("/api") ? cleaned : `${cleaned}/api`;
  }
  return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}

export function resolveHealthUrl(rawValue?: string): string {
  const cleaned = (rawValue || "").trim().replace(/\/+$/, "");
  if (!cleaned || cleaned === "/api") {
    return "/health";
  }
  if (/^https?:\/\//i.test(cleaned)) {
    const origin = cleaned.toLowerCase().endsWith("/api") ? cleaned.slice(0, -4) : cleaned;
    return `${origin}/health`;
  }
  const base = cleaned.toLowerCase().endsWith("/api") ? cleaned.slice(0, -4) : cleaned;
  return `${base || ""}/health`;
}

export function resolveEventChatWsUrl(
  eventId: string,
  ticket: string,
  rawApiUrl?: string,
  locationLike?: { protocol: string; host: string }
): string {
  const cleaned = (rawApiUrl || "").trim().replace(/\/+$/, "");
  let wsBase: string;
  if (/^https?:\/\//i.test(cleaned)) {
    const parsed = new URL(cleaned);
    wsBase = `${parsed.protocol === "https:" ? "wss:" : "ws:"}//${parsed.host}`;
  } else if (locationLike) {
    wsBase = `${locationLike.protocol === "https:" ? "wss:" : "ws:"}//${locationLike.host}`;
  } else if (typeof window !== "undefined") {
    wsBase = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
  } else {
    throw new Error("WebSocket URL requires window.location or explicit base URL.");
  }
  return `${wsBase}/ws/events/${eventId}/chat?ticket=${encodeURIComponent(ticket)}`;
}

export function getConfiguredApiOrigin(rawValue?: string): string | null {
  const cleaned = (rawValue || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(cleaned)) {
    return new URL(cleaned).origin;
  }
  return null;
}

const RAW_ENV_API_URL =
  typeof import.meta !== "undefined" && import.meta.env
    ? import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || "/api"
    : "/api";

export const API_BASE = resolveApiBase(RAW_ENV_API_URL);
export const HEALTH_URL = resolveHealthUrl(RAW_ENV_API_URL);
export const RAW_API_URL = RAW_ENV_API_URL;
