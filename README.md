# SevaConnect — NGO Volunteer Management System

Full-stack Progressive Web App (PWA) for NGO volunteer onboarding, nearby event discovery, shift scheduling, signed QR attendance, WeasyPrint PDFs, and analytics.

## Current Status: Phase 1
- Auth (Email/Password, Google OAuth, Password Reset, Rate Limiting & Account/IP Lockouts, RBAC)
- Volunteer Profiles, Onboarding Approval, Background Check Status, Private Validated ID/Avatar Uploads, >=6-digit Argon2id QR PIN setup
- Events CRUD with Map Pin, Geofence, Atomic Applications & Auto-Suggest Matching
- Basic Shifts CRUD, Calendar Feed, Atomic Shift Sign-Up (requires approved event application) & Overlap Conflict Detection
- Nearby Events Leaflet Map + Distance List (Geolocation + City/Pincode Fallback, 5/10/25/50 km & filters, Get Directions, Dashboard Widget)
- Web Push Subscriptions (`sw.ts`) + New-Event Radius Alerts + In-App Notifications + Dev Outbox
- Light/Dark Mode, English/Hindi (`en`/`hi`) i18n, Seed Data (1 Admin, 2 Coordinators, 20 Volunteers, 8 Events, Shifts)

## Setup
1. Add your MongoDB Atlas connection string (`MONGODB_URI`) to `backend/.env` (never commit `.env`).
2. Backend:
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe -m app.seed
   .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
   ```
3. Frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
4. Tests:
   ```powershell
   cd backend
   .\.venv\Scripts\pytest.exe -v
   ```
