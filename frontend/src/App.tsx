import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminVolunteersPage } from "./pages/admin/AdminVolunteersPage";
import { AttendancePage } from "./pages/admin/AttendancePage";
import { ManageEventsPage } from "./pages/admin/ManageEventsPage";
import { ReportsPage } from "./pages/admin/ReportsPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { CoordinatorDashboardPage } from "./pages/coordinator/CoordinatorDashboardPage";
import { ScannerPage } from "./pages/coordinator/ScannerPage";
import { EventDetailPage } from "./pages/volunteer/EventDetailPage";
import { EventsPage } from "./pages/volunteer/EventsPage";
import { MyQrCardPage } from "./pages/volunteer/MyQrCardPage";
import { MyShiftsPage } from "./pages/volunteer/MyShiftsPage";
import { NearbyEventsPage } from "./pages/volunteer/NearbyEventsPage";
import { ProfilePage } from "./pages/volunteer/ProfilePage";
import { VolunteerDashboardPage } from "./pages/volunteer/VolunteerDashboardPage";
import { UserRole } from "./types";

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-center text-sm">Loading...</div>;
  if (!user) return <Navigate to="/nearby" replace />;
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
  if (loading) return <div className="p-8 text-center text-sm">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppShell>
            <Routes>
              <Route path="/" element={<HomeRedirect />} />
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
          </AppShell>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
