import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { UserRole } from "./types";

const DashboardMotionShell = lazy(() =>
  import("./components/motion/DashboardMotionShell").then((m) => ({
    default: m.DashboardMotionShell
  }))
);

const LandingPage = lazy(() =>
  import("./pages/public/LandingPage").then((m) => ({ default: m.LandingPage }))
);
const LoginPage = lazy(() =>
  import("./pages/auth/LoginPage").then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import("./pages/auth/RegisterPage").then((m) => ({ default: m.RegisterPage }))
);
const ResetPasswordPage = lazy(() =>
  import("./pages/auth/ResetPasswordPage").then((m) => ({ default: m.ResetPasswordPage }))
);
const NearbyEventsPage = lazy(() =>
  import("./pages/volunteer/NearbyEventsPage").then((m) => ({ default: m.NearbyEventsPage }))
);
const EventsPage = lazy(() =>
  import("./pages/volunteer/EventsPage").then((m) => ({ default: m.EventsPage }))
);
const EventDetailPage = lazy(() =>
  import("./pages/volunteer/EventDetailPage").then((m) => ({ default: m.EventDetailPage }))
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

function RouteLoader() {
  return (
    <div
      role="status"
      aria-label="Loading view"
      className="flex min-h-[45vh] items-center justify-center p-8 text-sm font-medium text-muted-foreground"
    >
      <div className="flex items-center gap-3">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary" />
        <span>Loading SevaConnect…</span>
      </div>
    </div>
  );
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <RouteLoader />;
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
  const { user, loading } = useAuth();
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const location = useLocation();
  const { user } = useAuth();
  const isLandingRoute =
    !user && (location.pathname === "/" || location.pathname === "/welcome");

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
    </Routes>
  );

  return (
    <Suspense fallback={<RouteLoader />}>
      {isLandingRoute ? (
        routeElements
      ) : (
        <DashboardMotionShell locationKey={location.pathname}>
          {routeElements}
        </DashboardMotionShell>
      )}
    </Suspense>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppShell>
            <AppRoutes />
          </AppShell>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
