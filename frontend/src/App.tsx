import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import {
  RouteTransitionOverlay,
  RouteTransitionProvider,
  useDisplayLocation
} from "./components/motion/RouteTransitionOverlay";
const ServiceWorkerToast = lazy(() =>
  import("./components/shared/ServiceWorkerToast").then((m) => ({
    default: m.ServiceWorkerToast
  }))
);
import { ErrorBoundary } from "./components/shared/ErrorBoundary";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ToastProvider } from "./components/ui/ToastProvider";
import { GlobalParticleOverlay } from "./components/landing/GlobalParticleOverlay";
import { UserRole } from "./types";

const DashboardMotionShell = lazy(() =>
  import("./components/motion/DashboardMotionShell").then((m) => ({
    default: m.DashboardMotionShell
  }))
);

const loadLandingPage = () => import("./pages/public/LandingPage");
const loadLoginPage = () => import("./pages/auth/LoginPage");
const loadRegisterPage = () => import("./pages/auth/RegisterPage");
const loadResetPasswordPage = () => import("./pages/auth/ResetPasswordPage");
const loadNearbyEventsPage = () => import("./pages/volunteer/NearbyEventsPage");
const loadEventsPage = () => import("./pages/volunteer/EventsPage");
const loadEventDetailPage = () => import("./pages/volunteer/EventDetailPage");

function preloadPublicRoute(pathname: string) {
  if (pathname === "/" || pathname === "/welcome") void loadLandingPage();
  else if (pathname === "/login") void loadLoginPage();
  else if (pathname === "/register") void loadRegisterPage();
  else if (pathname === "/reset-password") void loadResetPasswordPage();
  else if (pathname === "/nearby") void loadNearbyEventsPage();
  else if (pathname === "/events") void loadEventsPage();
  else if (pathname.startsWith("/events/")) void loadEventDetailPage();
}

const LandingPage = lazy(() =>
  loadLandingPage().then((m) => ({ default: m.LandingPage }))
);
const LoginPage = lazy(() =>
  loadLoginPage().then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  loadRegisterPage().then((m) => ({ default: m.RegisterPage }))
);
const ResetPasswordPage = lazy(() =>
  loadResetPasswordPage().then((m) => ({ default: m.ResetPasswordPage }))
);
const NearbyEventsPage = lazy(() =>
  loadNearbyEventsPage().then((m) => ({ default: m.NearbyEventsPage }))
);
const EventsPage = lazy(() =>
  loadEventsPage().then((m) => ({ default: m.EventsPage }))
);
const EventDetailPage = lazy(() =>
  loadEventDetailPage().then((m) => ({ default: m.EventDetailPage }))
);
const VolunteerDashboardPage = lazy(() =>
  import("./pages/volunteer/VolunteerDashboardPage").then((m) => ({
    default: m.VolunteerDashboardPage
  }))
);
const MyQrCardPage = lazy(() =>
  import("./pages/volunteer/MyQrCardPage").then((m) => ({ default: m.MyQrCardPage }))
);
const AttendancePage = lazy(() =>
  import("./pages/admin/AttendancePage").then((m) => ({ default: m.AttendancePage }))
);
const ScannerPage = lazy(() =>
  import("./pages/coordinator/ScannerPage").then((m) => ({ default: m.ScannerPage }))
);
const ReportsPage = lazy(() =>
  import("./pages/admin/ReportsPage").then((m) => ({ default: m.ReportsPage }))
);
const CommunicationsPage = lazy(() =>
  import("./pages/shared/CommunicationsPage").then((m) => ({ default: m.CommunicationsPage }))
);
const BadgesLeaderboardPage = lazy(() =>
  import("./pages/volunteer/BadgesLeaderboardPage").then((m) => ({
    default: m.BadgesLeaderboardPage
  }))
);
const AnalyticsAuditPage = lazy(() =>
  import("./pages/admin/AnalyticsAuditPage").then((m) => ({ default: m.AnalyticsAuditPage }))
);
const MyShiftsPage = lazy(() =>
  import("./pages/volunteer/MyShiftsPage").then((m) => ({ default: m.MyShiftsPage }))
);
const ProfilePage = lazy(() =>
  import("./pages/volunteer/ProfilePage").then((m) => ({ default: m.ProfilePage }))
);
const CoordinatorDashboardPage = lazy(() =>
  import("./pages/coordinator/CoordinatorDashboardPage").then((m) => ({
    default: m.CoordinatorDashboardPage
  }))
);
const ManageEventsPage = lazy(() =>
  import("./pages/admin/ManageEventsPage").then((m) => ({ default: m.ManageEventsPage }))
);
const AdminDashboardPage = lazy(() =>
  import("./pages/admin/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminVolunteersPage = lazy(() =>
  import("./pages/admin/AdminVolunteersPage").then((m) => ({ default: m.AdminVolunteersPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import("./pages/public/PrivacyPolicyPage").then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import("./pages/public/TermsPage").then((m) => ({ default: m.TermsPage }))
);
const NotFoundPage = lazy(() =>
  import("./pages/public/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);

function RouteLoader({ wakingServer = false }: { wakingServer?: boolean }) {
  return (
    <div
      role="status"
      aria-label="Loading view"
      className="flex min-h-[45vh] flex-col items-center justify-center gap-2 bg-[#0B0F10] p-8 text-center text-sm font-medium text-[#D2DCDE]"
    >
      <div className="flex items-center gap-3">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#3FBFAD]" />
        <span>{wakingServer ? "Waking up the server…" : "Loading SevaConnect…"}</span>
      </div>
      {wakingServer && (
        <p className="max-w-xs text-xs text-[#9CA8AA]">
          Free-tier backend instances sleep when idle and usually respond within 20–30 seconds.
        </p>
      )}
    </div>
  );
}

function HomeRedirect() {
  const { user, loading, wakingServer } = useAuth();
  if (loading) return <RouteLoader wakingServer={wakingServer} />;
  if (!user) return <LandingPage />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  if (user.role === "coordinator") return <Navigate to="/coordinator" replace />;
  return <Navigate to="/dashboard" replace />;
}

function ProtectedRoute({
  children,
  roles
}: {
  children: React.ReactNode;
  roles?: UserRole[];
}) {
  const { user, loading, wakingServer } = useAuth();
  if (loading) return <RouteLoader wakingServer={wakingServer} />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

const PUBLIC_ROUTE_PATHS = new Set([
  "/",
  "/welcome",
  "/login",
  "/register",
  "/reset-password",
  "/nearby",
  "/events",
  "/privacy",
  "/terms"
]);

function isPublicRoutePath(pathname: string): boolean {
  return PUBLIC_ROUTE_PATHS.has(pathname) || pathname.startsWith("/events/");
}

const WORKSPACE_ROUTE_PREFIXES = [
  "/dashboard",
  "/my-qr",
  "/attendance",
  "/scanner",
  "/reports",
  "/communications",
  "/badges",
  "/analytics",
  "/shifts",
  "/profile",
  "/coordinator",
  "/admin"
];

function isWorkspaceRoutePath(pathname: string): boolean {
  return WORKSPACE_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function AppRoutes() {
  const location = useDisplayLocation();
  const { user } = useAuth();
  const useWorkspaceMotion =
    Boolean(user) && !isPublicRoutePath(location.pathname) && isWorkspaceRoutePath(location.pathname);

  const routeElements = (
    <Routes location={location}>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/welcome" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/nearby" element={<NearbyEventsPage />} />
      <Route path="/events" element={<EventsPage />} />
      <Route path="/events/:id" element={<EventDetailPage />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute roles={["volunteer"]}>
            <VolunteerDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-qr"
        element={
          <ProtectedRoute roles={["volunteer"]}>
            <MyQrCardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/attendance"
        element={
          <ProtectedRoute>
            <AttendancePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/scanner"
        element={
          <ProtectedRoute roles={["admin", "coordinator"]}>
            <ScannerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/reports"
        element={
          <ProtectedRoute roles={["admin", "coordinator"]}>
            <ReportsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/communications"
        element={
          <ProtectedRoute>
            <CommunicationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/badges"
        element={
          <ProtectedRoute>
            <BadgesLeaderboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/analytics"
        element={
          <ProtectedRoute roles={["admin"]}>
            <AnalyticsAuditPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/shifts"
        element={
          <ProtectedRoute>
            <MyShiftsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/coordinator"
        element={
          <ProtectedRoute roles={["coordinator", "admin"]}>
            <CoordinatorDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/events"
        element={
          <ProtectedRoute roles={["coordinator", "admin"]}>
            <ManageEventsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={["admin"]}>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/volunteers"
        element={
          <ProtectedRoute roles={["admin", "coordinator"]}>
            <AdminVolunteersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/events"
        element={
          <ProtectedRoute roles={["admin", "coordinator"]}>
            <ManageEventsPage />
          </ProtectedRoute>
        }
      />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );

  return (
    <ErrorBoundary>
      <Suspense fallback={<RouteLoader />}>
        {useWorkspaceMotion ? (
          <DashboardMotionShell locationKey={location.pathname}>
            {routeElements}
          </DashboardMotionShell>
        ) : (
          routeElements
        )}
      </Suspense>
    </ErrorBoundary>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <RouteTransitionProvider onRouteStart={preloadPublicRoute}>
              <AppShell>
                <AppRoutes />
              </AppShell>
              <RouteTransitionOverlay />
              <GlobalParticleOverlay />
              <Suspense fallback={null}>
                <ServiceWorkerToast />
              </Suspense>
            </RouteTransitionProvider>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
