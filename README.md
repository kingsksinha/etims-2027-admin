# ETIMS 2027 — Standalone Secretariat & Finance Admin Portal

Dedicated administrative console for ETIMS 2027 (NSIT Bihta, Patna), decoupled from the public conference website and sharing the same **Upstash Redis (`upstash-kv-indigo-book`)** store.

## Features
- **Server-Side JWT Auth (`/api/auth`):** `HS256` signed `HttpOnly` cookie sessions verified with `crypto.timingSafeEqual`.
- **Delegates & Finance Desk:** Live UTR verification toggle, Email Verified Pass (`mailto:`), printable QR pass, and formula-safe Finance CSV export.
- **Manuscripts Desk:** T1–T8 breakdown, peer-review status cycling (`Submitted → Under Review → Accepted`), printable submission slips, and CSV export.
- **Event-Day QR Check-In Desk:** Pass ID / QR string lookup with persistent Day 1 / Day 2 venue check-in flags.

## Deploying on Vercel
1. Import `etims-2027-admin` as a new Vercel project (Root Directory: `.`).
2. Under **Storage → Connect Database**, connect the existing **`upstash-kv-indigo-book`** Redis store (sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`).
3. Set Environment Variables in Vercel:
   - `ADMIN_EMAIL` (e.g. `admin@nsiterp.in`)
   - `ADMIN_PASSWORD_SHA256` (or `ADMIN_PASSWORD`)
   - `JWT_SECRET` (random 32+ character string)
