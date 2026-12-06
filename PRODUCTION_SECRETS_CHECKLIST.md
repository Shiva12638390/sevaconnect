# SevaConnect Production Secrets & Security Checklist

Review every item below before deploying **SevaConnect** (`backend/` and `frontend/`) to staging or production. Reference templates live in [.env.example](file:///C:/Projects/ngo-volunteer-management/.env.example), [backend/.env.example](file:///C:/Projects/ngo-volunteer-management/backend/.env.example), and [frontend/.env.example](file:///C:/Projects/ngo-volunteer-management/frontend/.env.example).

## 1. Secrets & Key Management (`backend/.env`)

- [ ] **Never commit `.env` files:** Confirm `backend/.env` and `frontend/.env` remain untracked (`.gitignore` excludes `.env`).
- [ ] **Database (`MONGODB_URI`, `MONGODB_DB_NAME`):** Use a dedicated MongoDB Atlas production cluster user with least-privilege read/write scope, TLS enforced (`mongodb+srv://`), and restricted IP allowlists rather than `0.0.0.0/0` where static egress IPs exist.
- [ ] **JWT Signing (`JWT_SECRET`, `JWT_ALGORITHM`):** Replace the development default (`dev-only-insecure-secret-change-in-env`) with a freshly generated >= 64-character high-entropy secret (`openssl rand -hex 32`). Rotate immediately if exposed.
- [ ] **QR HMAC Signing (`QR_HMAC_SECRET`, `QR_AUTO_ROTATE_DAYS`, `QR_ROTATION_GRACE_DAYS`):** Use a completely separate >= 64-character random secret from `JWT_SECRET` so volunteer/event QR tokens cannot forge auth sessions and vice versa.
- [ ] **Token Lifetimes (`ACCESS_TOKEN_MINUTES`, `REFRESH_TOKEN_DAYS`):** Keep access tokens short-lived (`30` minutes default) and refresh sessions bounded (`14` days default).
- [ ] **Google Sign-In (`GOOGLE_CLIENT_ID`, `ALLOW_DEMO_GOOGLE_AUTH`):** Keep `ALLOW_DEMO_GOOGLE_AUTH=false` in all deployed environments. Only configure `GOOGLE_CLIENT_ID` when verified OAuth origins and authorized JavaScript origins are finalized.

## 2. Origins, Transport & Storage (`backend/.env` & `frontend/.env`)

- [ ] **Strict Origins (`FRONTEND_URL`, `CORS_ORIGINS`):** Replace `http://localhost:5173` and `http://127.0.0.1:5173` with explicit `https://` production origins only (no wildcard `*`).
- [ ] **API Base URL (`VITE_API_BASE_URL`):** Point `frontend/.env` `VITE_API_BASE_URL` to your HTTPS API origin (or same-origin `/api` behind your reverse proxy).
- [ ] **Private Uploads (`UPLOAD_DIR`, `MAX_UPLOAD_MB`, `MAX_AVATAR_MB`):** Store `UPLOAD_DIR` (`storage/uploads`) on persistent private disk outside any public web root; keep file size caps enabled (`5` MB / `2` MB).
- [ ] **PDF Font Runtime (`WEASYPRINT_DLL_DIRECTORIES`):** Configure container/OS GTK/Pango/HarfBuzz libraries in Linux Docker images instead of Windows GTK paths.

## 3. Outbound Email, SMS & Web Push (Optional Channels)

- [ ] **SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`):** Populate real transactional SMTP credentials (TLS on port `587`); leaving `SMTP_HOST` empty keeps dispatches in local Dev Outbox mode only.
- [ ] **Web Push (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `VITE_VAPID_PUBLIC_KEY`):** Generate a matching VAPID ECDSA keypair, set `VAPID_PRIVATE_KEY` strictly server-side, and expose only `VITE_VAPID_PUBLIC_KEY` to the frontend build.
- [ ] **SMS Gateway (`SMS_WEBHOOK_URL`):** Configure an HTTPS SMS provider webhook authenticated out-of-band if SMS call-outs are enabled.

## 4. Production Build & Verification Gates

- [ ] **Demo Quick-Fill Stripped:** Confirm production bundle (`npm run build`) eliminates `import.meta.env.DEV` quick-fill buttons and test passwords (`Password123!`) from `dist/assets/LoginPage-*.js`.
- [ ] **Lazy Heavy Dependencies:** Keep `three@0.134.0` + `vanta` (landing scroll only), `recharts` (`AnalyticsCharts` lazy chunk), `html5-qrcode` (on-demand camera/file scan), and `leaflet` (map routes) excluded from the initial entry bundle.
- [ ] **Automated Suites Green Before Release:** Run frontend unit tests, TypeScript check + Vite build (`npm run build`), and backend `pytest` suite after final environment/config changes.
