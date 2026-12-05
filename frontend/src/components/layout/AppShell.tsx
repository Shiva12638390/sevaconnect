import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  Award,
  BarChart3,
  Bell,
  Calendar,
  ClipboardCheck,
  Compass,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Moon,
  PieChart,
  QrCode,
  ScanLine,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  WifiOff
} from "lucide-react";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { subscribeToNearbyPush } from "../../lib/push";
import { NotificationItem } from "../../types";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [bellOpen, setBellOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState<string>("");
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{ items: NotificationItem[]; unread_count: number }>("/notifications");
      setNotifs(res.items);
      setUnread(res.unread_count);
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [user?.id]);

  const toggleLanguage = async () => {
    const next = i18n.language === "hi" ? "en" : "hi";
    await i18n.changeLanguage(next);
    localStorage.setItem("sevaconnect_lang", next);
    if (user) {
      try {
        await apiFetch("/volunteers/me", {
          method: "PUT",
          body: JSON.stringify({ preferred_language: next })
        });
      } catch {
        // Ignore preference sync error
      }
    }
  };

  const handleEnablePush = async () => {
    const res = await subscribeToNearbyPush();
    setPushStatus(res.message);
  };

  const handleMarkRead = async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
    setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((c) => Math.max(0, c - 1));
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const navItems =
    user?.role === "admin"
      ? [
          { to: "/admin", label: t("nav.dashboard"), icon: LayoutDashboard },
          { to: "/admin/volunteers", label: t("nav.adminVolunteers"), icon: Users },
          { to: "/admin/events", label: t("nav.adminEvents"), icon: ShieldCheck },
          { to: "/scanner", label: t("nav.scanner"), icon: ScanLine },
          { to: "/attendance", label: t("nav.attendance"), icon: ClipboardCheck },
          { to: "/reports", label: t("nav.reports"), icon: FileBarChart2 },
          { to: "/analytics", label: t("nav.analytics"), icon: PieChart },
          { to: "/communications", label: t("nav.communications"), icon: Megaphone },
          { to: "/badges", label: t("nav.badges"), icon: Award },
          { to: "/nearby", label: t("nav.nearby"), icon: MapPin },
          { to: "/shifts", label: t("nav.shifts"), icon: Calendar },
          { to: "/profile", label: t("nav.profile"), icon: UserCheck }
        ]
      : user?.role === "coordinator"
      ? [
          { to: "/coordinator", label: t("nav.dashboard"), icon: LayoutDashboard },
          { to: "/coordinator/events", label: t("nav.adminEvents"), icon: ShieldCheck },
          { to: "/scanner", label: t("nav.scanner"), icon: ScanLine },
          { to: "/attendance", label: t("nav.attendance"), icon: ClipboardCheck },
          { to: "/reports", label: t("nav.reports"), icon: FileBarChart2 },
          { to: "/communications", label: t("nav.communications"), icon: Megaphone },
          { to: "/badges", label: t("nav.badges"), icon: Award },
          { to: "/admin/volunteers", label: t("nav.adminVolunteers"), icon: Users },
          { to: "/shifts", label: t("nav.shifts"), icon: Calendar },
          { to: "/nearby", label: t("nav.nearby"), icon: MapPin },
          { to: "/profile", label: t("nav.profile"), icon: UserCheck }
        ]
      : [
          { to: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
          { to: "/my-qr", label: t("nav.qrCard"), icon: QrCode },
          { to: "/attendance", label: t("nav.myHours"), icon: BarChart3 },
          { to: "/communications", label: t("nav.communications"), icon: Megaphone },
          { to: "/badges", label: t("nav.badges"), icon: Award },
          { to: "/nearby", label: t("nav.nearby"), icon: MapPin },
          { to: "/events", label: t("nav.events"), icon: Compass },
          { to: "/shifts", label: t("nav.shifts"), icon: Calendar },
          { to: "/profile", label: t("nav.profile"), icon: UserCheck }
        ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 pb-20 md:pb-0">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="SevaConnect" className="h-9 w-9 rounded-lg" />
            <div>
              <div className="text-sm font-bold tracking-tight text-teal-700 dark:text-teal-400">
                {t("app.name")}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("app.tagline")}</div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                <WifiOff className="h-3 w-3" /> Offline
              </span>
            )}
            {user && (
              <span className="hidden sm:inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                {user.role}
              </span>
            )}

            <button
              onClick={toggleLanguage}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              title="Switch Language"
            >
              {i18n.language === "hi" ? "EN" : "हिं"}
            </button>

            <button
              onClick={toggleTheme}
              className="rounded-lg border border-slate-200 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              aria-label="Toggle Theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && (
              <div className="relative">
                <button
                  onClick={() => {
                    setBellOpen((o) => !o);
                    loadNotifications();
                  }}
                  className="relative rounded-lg border border-slate-200 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unread > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                      {unread}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Notifications
                      </span>
                      <button
                        onClick={handleEnablePush}
                        className="rounded bg-teal-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-teal-700"
                      >
                        Enable Push
                      </button>
                    </div>
                    {pushStatus && (
                      <div className="mb-2 rounded bg-teal-50 p-1.5 text-[11px] text-teal-800 dark:bg-teal-900/40 dark:text-teal-200">
                        {pushStatus}
                      </div>
                    )}
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {notifs.length === 0 ? (
                        <p className="py-4 text-center text-xs text-slate-500">No notifications yet.</p>
                      ) : (
                        notifs.map((n) => (
                          <div
                            key={n.id}
                            onClick={() => !n.read && handleMarkRead(n.id)}
                            className={`cursor-pointer rounded-lg border p-2 text-xs ${
                              n.read
                                ? "border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40"
                                : "border-teal-200 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/50"
                            }`}
                          >
                            <div className="font-semibold">{n.title}</div>
                            <div className="mt-0.5 text-slate-600 dark:text-slate-300">{n.body}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {user ? (
              <button
                onClick={handleLogout}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t("nav.logout")}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/nearby"
                  className="hidden sm:inline-block rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t("nav.nearby")}
                </Link>
                <Link
                  to="/events"
                  className="hidden sm:inline-block rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t("nav.events")}
                </Link>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {t("auth.signIn")}
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  {t("auth.registerCta")}
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        {user && (
          <aside className="no-print hidden w-56 shrink-0 md:block">
            <nav className="sticky top-24 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? "bg-teal-700 text-white shadow-sm"
                          : "text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        )}

        <main className="min-w-0 flex-1">
          {user && (
            <div className="no-print mb-4 flex gap-1.5 overflow-x-auto pb-1 md:hidden">
              {navItems.map((item) => (
                <NavLink
                  key={`pill-${item.to}`}
                  to={item.to}
                  end
                  className={({ isActive }) =>
                    `shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                      isActive
                        ? "bg-teal-700 text-white"
                        : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <button
                onClick={handleLogout}
                className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {t("nav.logout")}
              </button>
            </div>
          )}
          {user?.role === "volunteer" && user.status === "pending" && (
            <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              {t("dashboard.pendingBanner")}
            </div>
          )}
          {user?.role === "volunteer" && user.status === "rejected" && (
            <div className="mb-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
              {t("dashboard.rejectedBanner")}
            </div>
          )}
          {children}
        </main>
      </div>

      {user && (
        <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex justify-around border-t border-slate-200 bg-white py-2 dark:border-slate-800 dark:bg-slate-900 md:hidden">
          {navItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 text-[11px] font-medium ${
                    isActive ? "text-teal-700 dark:text-teal-400" : "text-slate-500 dark:text-slate-400"
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-[68px]">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
