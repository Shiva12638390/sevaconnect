import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ApiError, apiFetch, clearStoredTokens, getStoredTokens, setStoredTokens, subscribeSlowServer } from "../api/client";
import { clearOfflineQr } from "../lib/offlineDb";
import { User } from "../types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  wakingServer: boolean;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: (idToken: string) => Promise<User>;
  loginWithQr: (qrToken: string, pin: string) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [wakingServer, setWakingServer] = useState(false);

  useEffect(() => {
    return subscribeSlowServer(setWakingServer);
  }, []);

  const refreshUser = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const me = await apiFetch<User>("/auth/me");
      setUser(me);
      return me;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        clearStoredTokens();
        setUser(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{ access_token: string; refresh_token: string; user: User }>(
      "/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      false
    );
    setStoredTokens(data.access_token, data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const loginWithGoogle = async (idToken: string) => {
    const data = await apiFetch<{ access_token: string; refresh_token: string; user: User }>(
      "/auth/google",
      { method: "POST", body: JSON.stringify({ id_token: idToken }) },
      false
    );
    setStoredTokens(data.access_token, data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const loginWithQr = async (qrToken: string, pin: string) => {
    const data = await apiFetch<{ access_token: string; refresh_token: string; user: User }>(
      "/auth/qr-login",
      { method: "POST", body: JSON.stringify({ qr_token: qrToken, pin }) },
      false
    );
    setStoredTokens(data.access_token, data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload: Record<string, unknown>) => {
    const data = await apiFetch<{ access_token: string; refresh_token: string; user: User }>(
      "/auth/register",
      { method: "POST", body: JSON.stringify(payload) },
      false
    );
    setStoredTokens(data.access_token, data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    const { refreshToken } = getStoredTokens();
    if (refreshToken) {
      try {
        await apiFetch("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refresh_token: refreshToken })
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    clearStoredTokens();
    await clearOfflineQr().catch(() => {});
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, wakingServer, login, loginWithGoogle, loginWithQr, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
