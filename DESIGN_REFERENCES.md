# SevaConnect Design References & UI Patterns

> Note: Mobbin MCP searches were bypassed per user direction (Mobbin MCP requires a paid plan). Patterns below document established industry UX structures adapted into SevaConnect's original teal/ember design system, self-hosted typography, and custom React/Tailwind components. No screens, logos, assets, or copy were copied.

---

## 1. Authentication (`LoginPage`, `RegisterPage`, `ResetPasswordPage`)
- **Pattern References:** Stripe-style single-column focused forms, Linear/Notion calm auth split layout, Eventbrite multi-section onboarding registration.
- **Structural Decisions:**
  - **Login (`LoginPage`):** Two-column desktop split (compact SevaConnect field-value summary on left, focused form card on right; single-column at `360px`/`768px`), ARIA `tablist` mode switcher (`Email & Password` vs `QR + PIN`), semantic `autoComplete` & `spellCheck={false}`, inline per-field validation messages, accessible password visibility toggle, and collapsible password reset drawer.
  - **Registration (`RegisterPage`):** Three numbered progressive sections (`01 Account`, `02 Location & Skills`, `03 Availability, Emergency Contact & ID`) with live inline validation (`validateRegisterForm`), `aria-pressed` skill/day/slot chips, and mobile-safe full-width controls.
  - **Reset Password (`ResetPasswordPage`):** Focused single-card recovery layout matching `LoginPage`, token + new password visibility toggle, inline validation parity (`validateResetPasswordForm`), and clear confirmation state.

---

## 2. Volunteer Profile & Security (`ProfilePage`)
- **Pattern References:** Stripe-style structured account settings cards, Linear settings section grouping, Meetup/Eventbrite member identity header.
- **Structural Decisions:**
  - **Identity Banner:** Elevated profile card showing avatar preview/monogram, truncated full name/email (`[overflow-wrap:anywhere]`), onboarding + background check `StatusBadge` chips, verified hours pill (`formatIndianNumber`), and accessible avatar upload trigger.
  - **Structured Settings Form:** Sectioned `Card` separating personal/location details, skills/languages, custom Base UI `Select` for Nearby Alert Radius (`5 / 10 / 25 / 50 km`), and emergency contact fields with inline `validateProfileForm` feedback.
  - **Verification & Security Grid:** Side-by-side cards (`1 col` on `360px`, `2 col` on `768px+`) for private ID document upload/preview and 6–12 digit QR Login PIN rotation with visibility toggles.

---

## 3. Volunteer Dashboard (`VolunteerDashboardPage`)
- **Pattern References:** Notion/Linear summary workspace cards, Meetup/Eventbrite nearby chapter discovery cards.
- **Structural Decisions:**
  - **Actionable Welcome Header:** `PageHeader` with volunteer name, city badge, status pill, quick link to Digital QR ID, and push-alert toggle.
  - **KPI Strip:** Three `StatCard` / verification cards (Verified Hours with Indian formatting, Upcoming Shifts, Background Check status + completed events).
  - **Events Near Me Grid:** `StaggerList` 2-column card grid displaying `CauseBadge`, `formatDistanceKm`, `formatIndianDate`, `open_spots`, Directions external link, and loading skeletons / `EmptyState`.
  - **Schedule & Applications Split:** Balanced 2-column grid for Upcoming Shifts (`formatIndianDateTime`) and Application Status list.

## 4. My Hours & Attendance Ledger (`AttendancePage`)
- **Pattern References:** Linear/Notion time-tracking ledger, Stripe inline form validation and compact KPI header strip.
- **Structural Decisions:**
  - **Role-Aware KPI Strip:** Three `StatCard` metrics formatted in `en-IN` (Verified Hours, Approved Sessions, Pending Review for volunteers; Loaded Entries, Pending Approvals, Logged Hours for staff).
  - **Validated Manual Hours Panel:** Replaces raw browser `<select>` inputs with custom accessible `Select`, adds live estimated duration preview, and enforces client-side parity (`check_out > check_in`, `<= 48h`, max 500-character notes).
  - **Prompt-Free Staff Review:** Replaces blocking `window.prompt` calls with an accessible inline hours-adjustment row/panel with `0 < hours <= 48` validation and per-row submission lock.
  - **Responsive Ledger:** Renders stacked cards on mobile (`< 768px`) to prevent horizontal cramping at `360px`, and a full tabular ledger on tablet/desktop (`>= 768px`) with certificate PDF downloads.

## 5. Announcements & Emergency Communications (`CommunicationsPage`)
- **Pattern References:** Linear/Slack inbox announcement stream, Notion/Alertmanager incident call-out cards, Stripe multi-channel dispatch composer.
- **Structural Decisions:**
  - **Accessible Tablist & KPI Strip:** Three `StatCard` metrics (Announcements, Pinned Notices, Emergency Call-Outs) paired with an ARIA `tablist`/`tabpanel` switcher across Announcements, Emergency Call-Outs, and Admin Bulk Dispatch.
  - **Pinned & Scoped Notice Cards:** Uses `StaggerList` `Card` items with pinned visual accents, scope/audience chips, `break-words` text wrapping at `360px`, and `formatIndianDateTime` timestamps.
  - **Validated Composers with Custom Selects:** Replaces all native `<select>` elements across Announcement Composer, Emergency Call-Out broadcast (`critical`/`high` urgency, `1-100 km` radius), and Admin Bulk Messaging (`any` sentinel mapped to `null`) with `@/components/ui/select` and loading locks.

## 6. Event Discovery, Nearby Map & Detail (`EventsPage`, `NearbyEventsPage`, `EventDetailPage`)
- **Pattern References:** Eventbrite opportunity marketplace cards, Meetup split map-and-list discovery, Stripe/Linear structured detail headers with safe destructive confirmation dialogs.
- **Structural Decisions:**
  - **Cause-Coded Opportunity Cards (`EventsPage`):** Pairs `CauseBadge` + `StatusBadge` headers, Indian-formatted schedules (`formatIndianDateTime`) and capacities (`formatIndianNumber`), skill tags, loading skeletons, and filter-reset `EmptyState`.
  - **Preserved Geocoded Map Split (`NearbyEventsPage`):** Keeps manual city/pincode geocoding (`resolveManualLocation`), GPS reverse-geocode (`reverseGeocodeCoords`), single-source `searchLocation`, custom `Select` controls, and `[overflow-wrap:anywhere]` intact while adding `PageHeader`, `CauseBadge`, `formatDistanceKm`, `Skeleton`, and `EmptyState`.
  - **Confirmed Application & Shift Controls (`EventDetailPage`):** Groups hero metadata (`CauseBadge`, location, `formatIndianTimeRange`, spot counts), adds loading states for apply/shift actions, uses an accessible `ConfirmDialog` for application withdrawals, and presents structured shift cards above the interactive `NearbyMap`, feedback, and chat panels.

## 7. Coordinator & Admin Dashboards (`CoordinatorDashboardPage`, `AdminDashboardPage`, `AdminVolunteersPage`, `ReportsPage`)
- **Pattern References:** Linear/Notion operational command centers, Stripe verification queues and segmented directory tables, Apple-clean export control panels.
- **Structural Decisions:**
  - **Coordinator Workspace (`CoordinatorDashboardPage`):** Adds `PageHeader` with fast links to QR Scanner and Assigned Events, three `StatCard` metrics (`Assigned Events`, `Assigned Volunteers`, `Confirmed Slots`), loading skeletons, `EmptyState`, and `StaggerList` event cards showing `CauseBadge`, `StatusBadge`, `formatIndianDateTime`, and operational quick links.
  - **Admin Command Center (`AdminDashboardPage`):** Uses a 4-column `StatCard` KPI header strip, interactive Pending Volunteer Approvals queue with per-row approval loading locks, Recent Notification Outbox feed (`formatIndianDateTime`), and a responsive events overview (`<768px` mobile cards and desktop table).
  - **Volunteer Roster & Reports (`AdminVolunteersPage`, `ReportsPage`):** Replaces all native `<select>` elements with accessible `@/components/ui/select`, adds responsive mobile cards + desktop table on the volunteer directory, adds an explicit `ConfirmDialog` for QR revocation, and wraps export controls in structured `Card` panels.

## 8. Landing Experience (`LandingPage`)
- **Pattern References:** Humanise Digital (kinetic display typography, scroll-scrubbed marquee tracks, dark matrix showcase) blended with Ankra (warm editorial Fraunces serif accents, organic pill geometry, approachable tone) strictly within SevaConnect's teal and ember color palette and original copy.
- **Structural Decisions:**
  - **Landmark & Reduced-Motion Hygiene:** Adds a `Skip to main content` link and explicit `<main id="main-content">` landmark before `<footer>`; skips mounting lazy `VantaDotsBg` (`three@0.134.0`) entirely when `prefers-reduced-motion` or low-power mode is active.
  - **Design-System Parity:** Replaces custom cause pills with semantic `CauseBadge` components, formats hero counters and roster capacities with `formatIndianNumber` / `formatIndianDate`, removes leftover untranslated strings from showcase arrays, and tunes card spacing for clean `360px` readability.


