# SevaConnect — NGO Volunteer Management System

Full-stack Progressive Web App (PWA) for NGO volunteer onboarding, nearby event discovery, conflict-free shift scheduling, signed offline QR attendance passes, WeasyPrint PDF reports/certificates, and operational analytics.

---

## Architecture & Key Features

- **Backend:** FastAPI, Motor (async MongoDB), MongoDB GridFS (durable storage for ID documents & avatars), PyJWT + Argon2id (`pwdlib`), APScheduler (`qr_maintenance_job`, `shift_reminder_job`), WebSockets (`EventChatPanel`), WeasyPrint PDFs + OpenPyXL XLSX/CSV exports.
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, GSAP + Lenis + Framer Motion (respecting `prefers-reduced-motion`), Leaflet nearby discovery map, `vite-plugin-pwa` (strict `NetworkOnly` for `/api/*` & auth; offline QR pass via IndexedDB).
- **Security Hardening:** Role-based access control (`admin`, `coordinator`, `volunteer`), strict per-IP & per-account rate limiting + lockouts, non-enumerating auth errors, magic-byte + Pillow image sanitization, strict production CORS/CSP/HSTS/security headers, GDPR/privacy self-service account deletion, and `/privacy` + `/terms` consent gates.

---

## Local Development Setup

### Prerequisites
- Python 3.12+
- Node.js 20+ & npm
- MongoDB Atlas connection string (`MONGODB_URI`)

### 1. Environment Templates
Never commit real `.env` files. Copy templates:
- Root reference: [`.env.example`](file:///C:/Projects/ngo-volunteer-management/.env.example)
- Backend: [`backend/.env.example`](file:///C:/Projects/ngo-volunteer-management/backend/.env.example) -> `backend/.env`
- Frontend: [`frontend/.env.example`](file:///C:/Projects/ngo-volunteer-management/frontend/.env.example) -> `frontend/.env`

### 2. Backend Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

#### Optional Dev-Only Sample Data (`ENV=development` required)
`app.seed` refuses to run unless `ENV=development` and requires explicit env vars (no default password is shipped):
```powershell
$env:ENV = "development"
$env:DEV_SEED_PASSWORD = "<choose-local-dev-password>"
$env:DEV_SEED_PIN = "<choose-6-digit-pin>"
.\.venv\Scripts\python.exe -m app.seed
```

### 3. Frontend Setup
```powershell
cd frontend
npm ci
npm run dev
```
Local dev opens on `http://localhost:5173` and proxies `/api`, `/health`, and `/ws` to `http://127.0.0.1:8000`.

---

## Administrative CLI Scripts (`backend/scripts/`)

- **Create Initial Admin (no hardcoded credentials):**
  ```powershell
  $env:ADMIN_EMAIL = "director@your-ngo.org"
  $env:ADMIN_PASSWORD = "<strong-password>"
  $env:ADMIN_FULL_NAME = "Program Director"
  .\.venv\Scripts\python.exe -m scripts.create_admin
  ```
- **Remove Seeded Demo Accounts (safe `--dry-run` default; pass `--apply` to delete):**
  ```powershell
  .\.venv\Scripts\python.exe -m scripts.delete_demo_users
  .\.venv\Scripts\python.exe -m scripts.delete_demo_users --apply
  # Add --include-demo-events to also delete the 8 sample events/shifts
  ```
- **Clean Legacy Event Title Suffixes:**
  ```powershell
  .\.venv\Scripts\python.exe -m scripts.cleanup_completed_event_titles --apply
  ```

---

## Deploying to Render

Deployment topology is declared in [`render.yaml`](file:///C:/Projects/ngo-volunteer-management/render.yaml):
1. **`sevaconnect-api` (Web Service):** Python runtime (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/health`, `ENV=production`, docs disabled). Note: if Render's Python buildpack lacks native Pango/Cairo shared libraries for WeasyPrint PDFs, switch the service to Docker using [`backend/Dockerfile`](file:///C:/Projects/ngo-volunteer-management/backend/Dockerfile).
2. **`sevaconnect-frontend` (Static Site):** Static build (`npm ci && npm run build`, publishes `dist`, SPA fallback rewrite `/* -> /index.html`, security headers, `VITE_API_URL` configured via dashboard).

All secrets use `sync: false` in `render.yaml` and must be entered in the Render Dashboard. See [`PRODUCTION_SECRETS_CHECKLIST.md`](file:///C:/Projects/ngo-volunteer-management/PRODUCTION_SECRETS_CHECKLIST.md) for the full env matrix, SPF/DKIM email setup, UptimeRobot `/health` monitoring, Google OAuth setup, and smoke-test checklist.

### Render Free-Tier Sleep Behavior
When the free `sevaconnect-api` web service idles (~15 minutes), in-process APScheduler jobs pause until the next HTTP request or `/health` monitor ping wakes the service:
- `qr_maintenance_job` (hourly volunteer QR auto-rotation + expired event completion)
- `shift_reminder_job` (every 5 minutes shift reminder enqueueing and retries)

The frontend automatically displays a calm `"Waking up the server…"` banner if an initial request waits on cold start (>2.5s).

---

## Tests & Verification

```powershell
# Backend suite (uses in-memory mongomock-motor test DB)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend unit tests + TypeScript & Vite production build
cd frontend
node --experimental-strip-types --test tests/*.test.ts
npm run build
```
