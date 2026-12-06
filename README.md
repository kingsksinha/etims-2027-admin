# ETIMS 2027 — Standalone Secretariat & Finance Admin Portal

Dedicated administrative & peer-review console for **ETIMS 2027 (NSIT Bihta, Patna)**, decoupled from the public conference website and sharing the same **Upstash Redis** store.

## Key Features
- **Role-Based JWT Auth (`/api/auth`):** `HS256` signed `HttpOnly; SameSite=Strict; Secure` cookie sessions with constant-time comparison (`crypto.timingSafeEqual`) and IP login rate-limiting (`429` after 10 failed attempts / 15 min).
  - **Super Admin (`ADMIN_EMAIL`) & Faculty RBAC (`/api/faculty`):** Full access to **Overview**, **Delegates**, **Manuscripts**, **QR Check-In Desk**, **Website CMS**, **Broadcast Notifications**, **Faculty Access**, and **Activity Audit Log** (**System Activity** + **Email Delivery**).
  - **TPC Manuscript Reviewer (`REVIEWER_EMAIL`):** Sees **only** **Manuscripts**, **Track Breakdown (T1–T8)**, **Detail Drawer** (abstract + uploaded PDF viewer/download via `/api/file`), **Manuscripts Excel**, and **Reviewer Audit Trail** (`etims2027:reviewer_audit_log`). Blocked (`403`) from delegate/finance/broadcast APIs.
- **Automatic Official Receipt & Cuttable PDF I-Card (`api/_icard.ts`):** Verifying a UTR (or clicking **Email Pass**) automatically sends a branded receipt email via Brevo/Resend and attaches a personalized A4 **Official Delegate I-Card (`.pdf`)** with the delegate's portrait photo, Pass ID, QR code, and cutting instructions.
- **Broadcast Notifications (`api/broadcast.ts`):** Targeted announcements (`All`, `Verified`, `Pending`, `Faculty`, `UG Students`, `Track T1–T8`), **Simple Text** & **HTML / CSS** composer modes, preset templates, eligible recipient preview, 50/batch rate limit, and Broadcast History with CSV export.
- **Email Delivery & Failure Log (`api/admin/email-logs/*`):** Capped 500-entry Redis list (`etims:email_logs`) tracking all sent/failed/bounced emails with **Retry**, **Retry All Failed**, and **Edit & Retry** modal.
- **Styled Excel (`.xlsx`) Exports (`src/utils/excelExport.ts`):** Zero-dependency multi-sheet `.xlsx` workbooks with Maroon/Gold headers, INR currency formatting, `SUM` totals, and summary tabs.
- **Session Idle Lock & Quota Protection:** 25-minute warning + 30-minute lock screen, zero background polling, and `guardedFetch` circuit breaker.
- **Platform-Independent:** Runs on **Vercel** *or* any **Node.js >= 20** server via `npm run build && npm start` (`server.mjs`).

## Environment Variables
| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `ADMIN_EMAIL` | Yes | Super Admin / Secretariat login email |
| `ADMIN_PASSWORD` | Yes | Super Admin / Secretariat login password (or `ADMIN_PASSWORD_SHA256`) |
| `REVIEWER_EMAIL` | Optional | TPC Reviewer login email (manuscripts-only access) |
| `REVIEWER_PASSWORD` | Optional | TPC Reviewer login password |
| `JWT_SECRET` | Yes | 32+ char random secret for signing JWT cookies |
| `KV_REST_API_URL` | Yes | Shared Upstash Redis REST URL |
| `KV_REST_API_TOKEN` | Yes | Shared Upstash Redis REST Token |
| `BREVO_API_KEY` | Recommended | Brevo API key for receipts, PDF I-Cards, and broadcasts |
| `BREVO_SENDER_EMAIL` | Optional | Verified Brevo sender address |
| `RESEND_API_KEY` | Optional | Resend API key fallback |
| `OTP_FROM_EMAIL` | Optional | Default sender address (`ETIMS 2027 <noreply@nsiterp.in>`) |
| `BROADCAST_FROM_EMAIL` | Optional | Sender override for Broadcast Notifications |

See [GUIDE.md](./GUIDE.md) for full committee operations, self-hosting instructions, and the Infrastructure Cost Analysis.
