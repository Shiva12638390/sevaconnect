import { API_BASE } from "../lib/apiConfig";

const ACCESS_KEY = "sevaconnect_access_token";
const REFRESH_KEY = "sevaconnect_refresh_token";

type SlowServerListener = (waking: boolean) => void;
const slowListeners = new Set<SlowServerListener>();
let inFlightCount = 0;
let slowTimer: ReturnType<typeof setTimeout> | null = null;
let wakingState = false;

function notifySlowListeners(next: boolean) {
  if (wakingState === next) return;
  wakingState = next;
  for (const fn of slowListeners) {
    fn(next);
  }
}

export function subscribeSlowServer(listener: SlowServerListener): () => void {
  slowListeners.add(listener);
  listener(wakingState);
  return () => {
    slowListeners.delete(listener);
  };
}

function beginTrackedRequest() {
  inFlightCount += 1;
  if (slowTimer === null && !wakingState) {
    slowTimer = setTimeout(() => {
      slowTimer = null;
      if (inFlightCount > 0) {
        notifySlowListeners(true);
      }
    }, 2500);
  }
}

function endTrackedRequest() {
  inFlightCount = Math.max(0, inFlightCount - 1);
  if (inFlightCount === 0) {
    if (slowTimer !== null) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    notifySlowListeners(false);
  }
}

async function trackedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  beginTrackedRequest();
  try {
    return await fetch(input, init);
  } finally {
    endTrackedRequest();
  }
}

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY)
  };
}

export function setStoredTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearStoredTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;
  try {
    const res = await trackedFetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        clearStoredTokens();
      }
      return null;
    }
    const data = await res.json();
    setStoredTokens(data.access_token, data.refresh_token);
    return data.access_token;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const { accessToken } = getStoredTokens();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const res = await trackedFetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retryOn401) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      headers.set("Authorization", `Bearer ${nextToken}`);
      const retryRes = await trackedFetch(`${API_BASE}${path}`, { ...options, headers });
      if (!retryRes.ok) {
        const errData = await retryRes.json().catch(() => ({}));
        throw new ApiError(retryRes.status, errData.detail || retryRes.statusText);
      }
      return retryRes.json();
    }
  }

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new ApiError(res.status, errData.detail || res.statusText);
  }

  return res.json();
}

export async function fetchPrivateBlobUrl(path: string): Promise<string> {
  const { accessToken } = getStoredTokens();
  const res = await trackedFetch(`${API_BASE}${path}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(res.status, err.detail || "Unable to fetch file");
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function downloadAuthenticatedFile(
  path: string,
  filename: string,
  options: RequestInit = {}
): Promise<void> {
  const { accessToken } = getStoredTokens();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const res = await trackedFetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(res.status, err.detail || "Failed to download file");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
