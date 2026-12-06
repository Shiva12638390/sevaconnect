# SevaConnect Production Secrets, Deployment & Security Checklist

Review and verify every item below before deploying **SevaConnect** (`backend/` and `frontend/`) to Render using [render.yaml](file:///C:/Projects/ngo-volunteer-management/render.yaml). Reference templates live in [.env.example](file:///C:/Projects/ngo-volunteer-management/.env.example), [backend/.env.example](file:///C:/Projects/ngo-volunteer-management/backend/.env.example), and [frontend/.env.example](file:///C:/Projects/ngo-volunteer-management/frontend/.env.example).

---

## 1. Environment Variables by Render Service

### A. Backend Web Service (`sevaconnect-api` -> `rootDir: backend`)

Pre-set in `render.yaml`:
- `ENV=production` — Disables Swagger/ReDoc/OpenAPI UI (`/docs`, `/redoc`, `/openapi.json`), disables Dev Outbox simulation fallback, activates HSTS and strict CORS/secret checks at startup, and blocks `app/seed.py`.
- `DEBUG=false` — Keeps FastAPI debug mode off.
- `ALLOW_DEMO_GOOGLE_AUTH=false` — Ensures demo OAuth bypass cannot start in production.
- `WEASYPRINT_DLL_DIRECTORIES=` (empty) — Disables Windows-only DLL lookup on Linux.

Enter via **Render Dashboard -> sevaconnect-api -> Environment** (`sync: false`):

| Variable | Required? | Description / Where to Obtain |
|---|---|---|
| `MONGODB_URI` | **Yes** | MongoDB Atlas SRV string (`mongodb+srv://...`) using a **fresh production database & least-privilege DB user** (never reuse a dev password). |
| `MONGODB_DB_NAME` | **Yes** | Dedicated production DB name, e.g. `sevaconnect_prod`. |
| `JWT_SECRET` | **Yes** | >=64-char random hex secret (`openssl rand -hex 32`). Distinct from `QR_HMAC_SECRET`. |
| `QR_HMAC_SECRET` | **Yes** | Distinct >=64-char random hex secret (`openssl rand -hex 32`) for QR badges. |
| `FRONTEND_URL` | **Yes** | Deployed HTTPS static site URL, e.g. `https://sevaconnect-frontend.onrender.com` (no trailing slash). Used in password reset links and fallback CORS. |
| `CORS_ORIGINS` | **Yes** | Exact deployed frontend HTTPS origin(s), e.g. `https://sevaconnect-frontend.onrender.com` (no `*`, no `localhost`). |
| `EMAIL_PROVIDER` | **Recommended** | `resend`, `brevo`, `smtp`, or `auto` (selects configured key). Required so **Forgot Password** and approval emails actually send. |
| `RESEND_API_KEY` | Optional (if Resend) | API key from Resend dashboard (HTTP API works reliably on Render free tier without SMTP port blocks). |
| `BREVO_API_KEY` | Optional (if Brevo) | API key from Brevo transactional email settings. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` | Optional (if SMTP) | SMTP relay host (`587` STARTTLS or `465` SSL), username, and password/API token. |
| `SMTP_FROM` | **Recommended** | Verified sender address on your domain, e.g. `noreply@yourdomain.org`. |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Optional | Matching ECDSA VAPID keypair (`VAPID_PRIVATE_KEY` stays server-only; `VAPID_SUBJECT` = `mailto:admin@yourdomain.org`). |
| `SMS_WEBHOOK_URL` | Optional | HTTPS SMS gateway endpoint if SMS emergency call-outs are enabled. |
| `GOOGLE_CLIENT_ID` | Optional (later) | Leave **blank** until Google Sign-In is explicitly enabled (see Section 5). |

### B. Frontend Static Site (`sevaconnect-frontend` -> `rootDir: frontend`)

Enter via **Render Dashboard -> sevaconnect-frontend -> Environment** (`sync: false`):

| Variable | Required? | Description / Where to Obtain |
|---|---|---|
| `VITE_API_URL` | **Yes** | Deployed backend Web Service HTTPS origin, e.g. `https://sevaconnect-api.onrender.com` (frontend normalizes both root URL and `/api`). Trigger a frontend rebuild after changing `VITE_*` vars. |
| `VITE_VAPID_PUBLIC_KEY` | Optional | Must match `VAPID_PUBLIC_KEY` on backend if Web Push is enabled. |
| `VITE_GOOGLE_CLIENT_ID` | Optional (later) | Leave **blank** until ready to activate Google Sign-In. |

---

## 2. Database, Storage & WeasyPrint PDF Notes

- [ ] **Fresh Production Database & Initial Admin:** Never run `backend/app/seed.py` in production (`ENV=production` blocks it). Provision the first NGO Admin with env vars only:
  ```bash
  ADMIN_EMAIL=director@yourdomain.org ADMIN_PASSWORD='<strong-password>' python -m scripts.create_admin
  ```
- [ ] **Cleanup Script (if ever pruning dev/staging demo data):** Preview with `python -m scripts.delete_demo_users` (dry-run) before passing `--apply`.
- [ ] **Uploaded Files (GridFS):** Avatars and private ID documents are saved in MongoDB **GridFS** (`fs.files` + `fs.chunks`) so files survive Render container sleeps, restarts, and redeploys.
- [ ] **WeasyPrint Native Libraries on Render:** WeasyPrint PDF generation requires `libpango-1.0-0`, `libpangocairo-1.0-0`, `libgdk-pixbuf-2.0-0`, and Devanagari/Noto fonts. If Render's `runtime: python` image fails on PDF export with a missing shared library (`libgobject` / `libpango`), switch `sevaconnect-api` in Render to Docker using the included [backend/Dockerfile](file:///C:/Projects/ngo-volunteer-management/backend/Dockerfile).

---

## 3. Transactional Email Deliverability (SPF, DKIM, DMARC)

Configure DNS records on the sending domain matching `SMTP_FROM` so password-reset and status emails reach inboxes instead of spam folders:
- [ ] **SPF (`TXT` record at `@`):** Authorize your mail provider (for example `v=spf1 include:_spf.resend.com ~all` or Brevo/SMTP host SPF include).
- [ ] **DKIM (`CNAME` or `TXT` selectors):** Add all DKIM keys supplied by Resend / Brevo / your SMTP provider and confirm "Verified" status in their dashboard.
- [ ] **DMARC (`TXT` at `_dmarc`):** Start with `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.org` and move to `p=quarantine` / `p=reject` after verification.

---

## 4. Background Jobs & Uptime Monitoring (Render Free Tier)

- **Which background jobs stop when Render sleeps (~15 min idle):**
  - `qr_maintenance_job` (hourly APScheduler interval in [scheduler_service.py](file:///C:/Projects/ngo-volunteer-management/backend/app/services/scheduler_service.py)) — auto-rotates volunteer QR codes with a grace period and marks ended events as `completed`.
  - `shift_reminder_job` (every 5 minutes) — enqueues 24-hour and 2-hour shift reminders and retries failed dispatches.
- [ ] **Keep-Alive Ping (UptimeRobot):** Create an HTTP monitor at `https://uptimerobot.com` pinging `https://<your-backend>.onrender.com/health` every **5 minutes**. This keeps `/health` monitored, alerts on downtime, and minimizes cold-start spin-up latency (with free-tier monthly instance-hour limits kept in mind).

---

## 5. Google Sign-In Production Checklist (Keep Disabled Until Ready)

When ready to activate Google Sign-In later:
1. Create a Web Application OAuth 2.0 Client ID in Google Cloud Console -> *APIs & Services -> Credentials*.
2. Add **Authorized JavaScript origins**: `https://<your-frontend-domain>` (no trailing slash).
3. Add **Authorized redirect URIs** if using redirect flows, configure the OAuth Consent Screen with verified Privacy Policy (`/privacy`) and Terms (`/terms`) URLs, and publish from Testing to Production.
4. Set identical Client ID in Render env vars `GOOGLE_CLIENT_ID` (`sevaconnect-api`) and `VITE_GOOGLE_CLIENT_ID` (`sevaconnect-frontend`), keep `ALLOW_DEMO_GOOGLE_AUTH=false`, and redeploy frontend.

---

## 6. Post-Deploy Smoke-Test Checklist

Verify all flows on the live deployed URLs after deploy:
- [ ] Open `https://<backend>/health` -> returns `200 {"status": "ok", "database": "connected", ...}` and `/docs` returns `404`.
- [ ] **Register:** Submit `/register` on the live site (confirm Consent checkbox required, role cannot be elevated, lands with `pending` status and redirects cleanly).
- [ ] **Admin Approval:** Sign in with your `create_admin.py` Admin account and approve the newly registered volunteer.
- [ ] **Login & Logout:** Sign in with email/password on desktop & `360px` mobile; confirm DevTools Network/Application shows **no cached `/api/*` responses** inside Service Worker Cache Storage.
- [ ] **Forgot Password / Reset Password:** Trigger password reset on `/login`, open the real transactional email link `/reset-password?token=...`, set a new password, and confirm old refresh tokens fail.
- [ ] **Private ID & Avatar Upload:** Upload an ID document and avatar on `/profile`; confirm both download after triggering a backend restart/redeploy (proving GridFS persistence) and return `403` for unrelated volunteers/coordinators.
- [ ] **Event Signup & Attendance:** Apply to an open event, approve as Admin/Coordinator, sign up for a shift without overlap errors.
- [ ] **QR + PIN Login:** Set a >=6-digit QR PIN on `/profile`, open `/my-qr`, and test QR + PIN sign-in on `/login` + QR scanner check-in.
- [ ] **Mobile `360px` Check & Legal Routes:** Verify `/privacy`, `/terms`, unknown route `/nonexistent` (404 page), and `Profile -> Delete My Account` flow end-to-end.
