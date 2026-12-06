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

