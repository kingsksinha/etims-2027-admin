# ETIMS 2027 — Standalone Secretariat & Finance Admin Portal

Dedicated administrative & peer-review console for **ETIMS 2027 (NSIT Bihta, Patna)**, decoupled from the public conference website and sharing the same **Upstash Redis** store.

## Key Features
- **Role-Based JWT Auth (`/api/auth`):** `HS256` signed `HttpOnly; SameSite=Strict; Secure` cookie sessions with constant-time comparison (`crypto.timingSafeEqual`) and IP login rate-limiting (`429` after 10 failed attempts / 15 min).
  - **Secretariat & Finance Admin (`ADMIN_EMAIL`):** Sees **Delegates & Finance**, **Email OTP Verification Status** (`emailVerified` badge, filter chip, `emailVerifiedAt` timestamp, CSV column), **Revenue Analytics**, **Duplicate UTR Detection (⚠️)**, **Event-Day QR Check-In** (with live **Scan with Camera** via `jsqr` + manual Pass ID/UTR input), **Finance CSV**, and **Activity Audit Trail** (`etims2027:audit_log`).
  - **TPC Manuscript Reviewer (`REVIEWER_EMAIL`):** Sees **only** **Manuscripts**, **Track Breakdown (T1–T8)**, **Detail Drawer** (abstract + uploaded PDF viewer/download via `/api/file`), **Manuscripts CSV**, and **Reviewer Audit Trail** (`etims2027:reviewer_audit_log`). Blocked (`403`) from delegate/finance APIs.
- **Bulk Actions, Smart Filters & Optimistic UI:** Multi-select bulk updates (`Promise.allSettled`), single/bulk record deletion with confirmation modal, URL-synced filter chips, and `structuredClone` snapshot rollback with toast feedback.
- **Quota Protection:** Zero background polling, `guardedFetch` (2s dedup, 8s timeout, backoff, 30s circuit breaker), and a header **KV Usage Safety Indicator**.
- **Session Idle Lock:** 25-minute warning banner + 30-minute lock screen (`sessionStorage`-persisted).
- **Platform-Independent:** Runs on **Vercel** *or* any **Node.js >= 20** server via `npm run build && npm start` (`server.mjs`).

## Environment Variables
| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `ADMIN_EMAIL` | Yes | Secretariat / Finance login email |
| `ADMIN_PASSWORD` | Yes | Secretariat / Finance login password (or `ADMIN_PASSWORD_SHA256`) |
| `REVIEWER_EMAIL` | Optional | TPC Reviewer login email (manuscripts-only access) |
| `REVIEWER_PASSWORD` | Optional | TPC Reviewer login password |
| `JWT_SECRET` | Yes | 32+ char random secret for signing JWT cookies |
| `KV_REST_API_URL` | Yes | Shared Upstash Redis REST URL |
| `KV_REST_API_TOKEN` | Yes | Shared Upstash Redis REST Token |

See [GUIDE.md](./GUIDE.md) for full committee operations, self-hosting instructions, and the Infrastructure Cost Analysis.
