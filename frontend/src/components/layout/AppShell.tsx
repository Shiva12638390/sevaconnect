import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useDisplayLocation } from "../motion/RouteTransitionOverlay";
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
  Menu,
  Moon,
  PieChart,
  QrCode,
  ScanLine,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  WifiOff,
  X
} from "lucide-react";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import {
  toggleMotionPreference,
  usePrefersReducedMotion
} from "../landing/usePrefersReducedMotion";
import { subscribeToNearbyPush } from "../../lib/push";
import { NotificationItem } from "../../types";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, wakingServer, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useDisplayLocation();

  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [bellOpen, setBellOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState<string>("");
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [landingBrandOpen, setLandingBrandOpen] = useState(false);
  const [landingHeaderDark, setLandingHeaderDark] = useState(true);
  const [activeLandingSection, setActiveLandingSection] = useState<string>("hero");
  const [isScrolled, setIsScrolled] = useState(false);

  const isLandingRoute =
    !user && (location.pathname === "/" || location.pathname === "/welcome");
  const isLoginBackdropRoute = !user && location.pathname === "/login";

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => setIsScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!isLandingRoute) {
      setLandingBrandOpen(false);
      setLandingHeaderDark(false);
      return;
    }
    setLandingHeaderDark(true);
    setLandingBrandOpen(true);

    let observer: IntersectionObserver | undefined;
    const attachObserver = () => {
      observer?.disconnect();
      if (typeof IntersectionObserver === "undefined") return;
      const sectionIds = ["hero", "nearby-section", "volunteers-section", "impact-section", "voices-section"];
      const elements = sectionIds
        .map((id) => document.getElementById(id))
        .filter((el): el is HTMLElement => el !== null);
      if (elements.length > 0) {
        observer = new IntersectionObserver(
          (entries) => {
            const visible = entries
              .filter((e) => e.isIntersecting)
              .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
            if (visible[0]?.target?.id) setActiveLandingSection(visible[0].target.id);
          },
          { rootMargin: "-25% 0px -45% 0px", threshold: [0.15, 0.4] }
        );
        elements.forEach((el) => observer?.observe(el));
      }
    };

    const onHeaderSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ open?: boolean; dark?: boolean }>).detail || {};
      if (typeof detail.open === "boolean") setLandingBrandOpen(detail.open);
      if (typeof detail.dark === "boolean") setLandingHeaderDark(detail.dark);
      attachObserver();
    };
    window.addEventListener("sevaconnect:landing-header", onHeaderSync);
    attachObserver();

    return () => {
      window.removeEventListener("sevaconnect:landing-header", onHeaderSync);
      observer?.disconnect();
    };
  }, [isLandingRoute]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setBellOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!bellOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBellOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bellOpen]);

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

  const publicLinks = [
    { to: "/nearby", label: t("nav.nearby") },
    { to: "/events", label: t("nav.events") },
    { to: "/login", label: t("auth.signIn") }
  ];

  return (
    <div className={`flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-background text-foreground ${user ? "pb-20 md:pb-0" : ""}`}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>
      <header
        className={`no-print z-40 w-full transition-[background-color,border-color,backdrop-filter,box-shadow] duration-300 ${
          isLandingRoute ? "fixed inset-x-0 top-0" : "sticky top-0"
        } ${
          isLandingRoute && !isScrolled
            ? `border-b border-transparent bg-transparent backdrop-blur-none ${landingHeaderDark ? "text-[#F5F7F7]" : "text-[#0B1719]"}`
            : isLandingRoute && landingHeaderDark
              ? "border-b border-white/10 bg-[#0B1416]/90 text-[#F5F7F7] backdrop-blur-xl"
              : isLoginBackdropRoute
                ? "border-b border-white/10 bg-[#0B1416]/80 text-[#F5F7F7] backdrop-blur-xl"
                : isLandingRoute
                  ? "border-b border-[#0B0F10]/10 bg-[#FAFDFC]/95 text-[#0B1719] backdrop-blur-xl"
                  : "border-b border-border/80 bg-white/80 text-foreground backdrop-blur-xl dark:bg-[#0B0F10]/85 dark:text-[#F5F7F7]"
        }`}
      >
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:gap-6 sm:px-8">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] sm:gap-2.5"
          >
            <img src="/logo.svg" alt="SevaConnect" className="h-8 w-8 shrink-0 rounded-xl shadow-sm sm:h-9 sm:w-9" />
            <div className="min-w-0">
              <div
                className={`whitespace-nowrap text-sm font-extrabold tracking-tight sm:text-base ${
                  isLandingRoute ? "sm:sr-only" : ""
                } ${
                  (isLandingRoute && landingHeaderDark) || isLoginBackdropRoute
                    ? "text-[#F5F7F7]"
                    : "text-[#0A5C53] dark:text-[#3FBFAD]"
                }`}
              >
                {t("app.name")}
              </div>
              {!isLandingRoute && (
                <div
                  className={`hidden whitespace-nowrap text-[11px] font-medium sm:block ${
                    isLoginBackdropRoute ? "text-slate-300" : "text-muted-foreground"
                  }`}
                >
                  {t("app.tagline")}
                </div>
              )}
            </div>
          </Link>

          {!user && (
            <nav aria-label="Public navigation" className="hidden items-center gap-6 lg:flex xl:gap-7">
              {isLandingRoute && (
                <>
                  <a
                    href="#nearby-section"
                    className={`seva-nav-draw whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] ${
                      activeLandingSection === "nearby-section"
                        ? landingHeaderDark
                          ? "font-semibold text-[#3FBFAD]"
                          : "font-semibold text-[#0D6B61]"
                        : landingHeaderDark
                          ? "text-[#E5ECEC] hover:text-[#F28C28]"
                          : "text-[#132A2E] hover:text-[#0D6B61]"
                    }`}
                  >
                    Nearby
                  </a>
                  <a
                    href="#voices-section"
                    className={`seva-nav-draw whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] ${
                      activeLandingSection === "voices-section"
                        ? landingHeaderDark
                          ? "font-semibold text-[#3FBFAD]"
                          : "font-semibold text-[#0D6B61]"
                        : landingHeaderDark
                          ? "text-[#E5ECEC] hover:text-[#F28C28]"
                          : "text-[#132A2E] hover:text-[#0D6B61]"
                    }`}
                  >
                    Voices
                  </a>
                </>
              )}
              {publicLinks.map((item) => {
                const isSignInLink = item.to === "/login";
                if (isSignInLink) {
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={location.pathname === item.to ? "page" : undefined}
                      className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] ${
                        (isLandingRoute && landingHeaderDark) || isLoginBackdropRoute
                          ? "border-white/25 bg-white/[0.06] text-[#F5F7F7] hover:border-[#3FBFAD] hover:text-[#3FBFAD]"
                          : location.pathname === item.to
                            ? "border-[#0A5C53] bg-[#0A5C53] text-white dark:border-[#3FBFAD] dark:bg-[#3FBFAD] dark:text-[#06201C]"
                            : "border-border bg-card text-foreground hover:border-primary"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                }
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={location.pathname === item.to ? "page" : undefined}
                    className={`seva-nav-draw whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] ${
                      (isLandingRoute && landingHeaderDark) || isLoginBackdropRoute
                        ? "text-[#E5ECEC] hover:text-[#F28C28]"
                        : location.pathname === item.to
                          ? "font-semibold text-[#0A5C53] dark:text-[#3FBFAD]"
                          : "text-foreground/85 hover:text-[#0A5C53] dark:hover:text-[#3FBFAD]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ember-100 px-2.5 py-0.5 text-xs font-semibold text-ember-700 dark:bg-ember-700/30 dark:text-ember-200">
                <WifiOff className="h-3 w-3" /> Offline
              </span>
            )}
            {user && (
              <span className="hidden sm:inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                {user.role}
              </span>
            )}

            <button
              type="button"
              onClick={() => toggleMotionPreference()}
              className={`btn-tactile hidden h-9 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition sm:inline-flex ${
                isLandingRoute && landingHeaderDark
                  ? "border-white/20 bg-white/[0.06] text-[#F5F7F7] hover:border-[#3FBFAD]"
                  : "border-border bg-card text-foreground hover:bg-muted"
              }`}
              aria-label={`Motion effects ${reducedMotion ? "off" : "on"}`}
            >
              Motion: {reducedMotion ? "Off" : "On"}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className={`btn-tactile flex h-10 w-10 items-center justify-center rounded-full border transition ${
                isLandingRoute && landingHeaderDark
                  ? "border-white/20 bg-white/[0.06] text-[#F5F7F7] hover:border-[#3FBFAD]"
                  : "border-border bg-card text-foreground hover:bg-muted"
              }`}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-ember-400" />
              ) : (
                <Moon className={`h-4 w-4 ${isLandingRoute && landingHeaderDark ? "text-[#3FBFAD]" : "text-teal-700"}`} />
              )}
            </button>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setBellOpen((o) => !o);
                    loadNotifications();
                  }}
                  className="btn-tactile relative flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
                  aria-label="Notifications"
                  aria-expanded={bellOpen}
                >
                  <Bell className="h-4 w-4" />
                  {unread > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ember-500 px-1 text-[10px] font-bold text-white">
                      {unread}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-border bg-card p-3 shadow-xl">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Notifications
                      </span>
                      <button
                        type="button"
                        onClick={handleEnablePush}
                        className="rounded-full bg-teal-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-800"
                      >
                        Enable Push
                      </button>
                    </div>
                    {pushStatus && (
                      <div className="mb-2 rounded-lg bg-teal-50 p-2 text-[11px] text-teal-900 dark:bg-teal-950/60 dark:text-teal-200">
                        {pushStatus}
                      </div>
                    )}
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {notifs.length === 0 ? (
                        <p className="py-4 text-center text-xs text-muted-foreground">No notifications yet.</p>
                      ) : (
                        notifs.map((n) => (
                          <button
                            type="button"
                            key={n.id}
                            onClick={() => !n.read && handleMarkRead(n.id)}
                            className={`w-full cursor-pointer rounded-xl border p-2.5 text-left text-xs transition-colors ${
                              n.read
                                ? "border-border bg-muted/40"
                                : "border-teal-300 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/40"
                            }`}
                          >
                            <div className="font-semibold [overflow-wrap:anywhere]">{n.title}</div>
                            <div className="mt-0.5 text-muted-foreground [overflow-wrap:anywhere]">{n.body}</div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="btn-tactile hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold hover:bg-muted"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t("nav.logout")}
              </button>
            ) : (
              <>
                <Link
                  to="/register"
                  aria-label={t("auth.registerCta")}
                  className={`btn-tactile inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-2 text-xs font-bold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD] sm:px-4 ${
                    isLandingRoute && landingHeaderDark
                      ? "border-[#3FBFAD] bg-[#3FBFAD] text-[#06201C] hover:bg-[#52D1BF]"
                      : "border-[#0A5C53] bg-[#0A5C53] text-white hover:bg-[#084741] dark:border-[#3FBFAD] dark:bg-[#3FBFAD] dark:text-[#06201C] dark:hover:bg-[#52D1BF]"
                  }`}
                >
                  <span className="sm:hidden">Apply</span>
                  <span className="hidden sm:inline">{t("auth.registerCta")}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className={`btn-tactile inline-flex h-10 w-10 items-center justify-center rounded-full border lg:hidden ${
                    isLandingRoute && landingHeaderDark
                      ? "border-white/20 bg-white/[0.06] text-[#F5F7F7] hover:border-[#3FBFAD]"
                      : "border-border bg-card text-foreground"
                  }`}
                  aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                  aria-expanded={mobileMenuOpen}
                >
                  {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <AnimatePresence>
        {!user && mobileMenuOpen && (
          <motion.div
            key="mobile-nav-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#0B0F10]/95 p-6 text-[#F5F7F7] backdrop-blur-2xl lg:hidden"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <span className="text-base font-extrabold tracking-tight text-[#3FBFAD]">
                {t("app.name")}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation overlay"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FBFAD]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav aria-label="Mobile public navigation" className="flex flex-col gap-3 py-6">
              {[...publicLinks, { to: "/register", label: t("auth.registerCta") }].map((item, idx) => (
                <motion.div
                  key={item.to}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 * idx, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Link
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-2xl border px-5 py-4 text-xl font-bold transition ${
                      item.to === "/register"
                        ? "border-[#3FBFAD] bg-[#3FBFAD] text-[#06201C]"
                        : "border-white/10 bg-white/[0.04] text-[#F5F7F7] hover:border-[#F28C28]/60"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className={`text-sm font-semibold ${item.to === "/register" ? "text-[#06201C]" : "text-[#F28C28]"}`}>
                      0{idx + 1}
                    </span>
                  </Link>
                </motion.div>
              ))}
              <button
                type="button"
                onClick={() => toggleMotionPreference()}
                className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-3 text-base font-bold text-[#F5F7F7] transition hover:border-[#3FBFAD]"
              >
                <span>Motion</span>
                <span className={reducedMotion ? "text-[#F28C28]" : "text-[#3FBFAD]"}>
                  {reducedMotion ? "Off" : "On"}
                </span>
              </button>
            </nav>

            <p className="text-sm text-[#9CA8AA]">
              {t("app.tagline")}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {wakingServer && (
        <div
          role="status"
          aria-live="polite"
          className="no-print border-b border-teal-300/70 bg-teal-50 px-4 py-2 text-center text-xs font-medium text-teal-950 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-100"
        >
          Waking up the server… Free-tier hosting may take up to 30 seconds after inactivity.
        </div>
      )}

      {isLandingRoute ? (
        <main id="main-content" className="min-w-0 flex-1">
          {children}
        </main>
      ) : (
        <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-1 gap-6 px-4 py-6 sm:px-6">
          {user && (
            <aside className="no-print hidden w-56 shrink-0 md:block">
              <nav aria-label="Workspace navigation" className="sticky top-24 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                          isActive
                            ? "bg-teal-800 text-white shadow-sm dark:bg-teal-700 dark:text-white"
                            : "text-foreground/80 hover:bg-muted hover:text-foreground"
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </aside>
          )}

          <main id="main-content" className="flex w-full min-w-0 max-w-full flex-1 flex-col">
            {user && (
              <div className="no-print mb-4 flex w-full max-w-full min-w-0 gap-1.5 overflow-x-auto pb-1 md:hidden">
                {navItems.map((item) => (
                  <NavLink
                    key={`pill-${item.to}`}
                    to={item.to}
                    end
                    className={({ isActive }) =>
                      `shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                        isActive
                          ? "bg-teal-800 text-white dark:bg-teal-700 dark:text-white"
                          : "border border-border bg-card text-foreground/85"
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="shrink-0 rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                >
                  {t("nav.logout")}
                </button>
              </div>
            )}
            {user?.role === "volunteer" && user.status === "pending" && (
              <div className="mb-5 rounded-xl border border-ember-300 bg-ember-50 px-4 py-3 text-sm text-ember-700 dark:border-ember-700/50 dark:bg-ember-700/20 dark:text-ember-200">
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
      )}

      {!isLandingRoute && (
        <footer
          className={`no-print relative z-10 mt-auto border-t px-4 py-4 text-xs sm:px-6 ${
            isLoginBackdropRoute
              ? "border-white/10 bg-[#0B1416]/80 text-slate-200 backdrop-blur-md"
              : "border-border bg-card/60 text-muted-foreground"
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span>SevaConnect NGO Volunteer Portal</span>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/privacy" className="hover:text-foreground hover:underline">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-foreground hover:underline">
                Terms of Service
              </Link>
            </div>
          </div>
        </footer>
      )}

      {user && (
        <nav
          aria-label="Mobile quick bar"
          className="no-print fixed bottom-0 left-0 right-0 z-30 flex justify-around border-t border-border bg-card/95 py-2 backdrop-blur md:hidden"
        >
          {navItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 text-[11px] font-semibold ${
                    isActive ? "text-teal-800 dark:text-teal-300" : "text-muted-foreground"
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span className="max-w-[68px] truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
