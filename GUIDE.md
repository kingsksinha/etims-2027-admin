# ETIMS 2027 — Secretariat Admin Portal Guide

This guide covers both **daily operations** (for the Organizing Committee, Finance Desk, and Convenors) and **hosting/deployment** (for the IT team on Vercel, a custom `nsiterp.in` domain, or a self-hosted Node.js server).

---

## Part 1: Daily Operations Guide (Organizing Committee & Finance Desk)

You do **not** need GitHub, Vercel, or any coding tools for daily conference work. Just open your Admin Portal URL in any browser and sign in with your Secretariat email and password.

### 1. Signing In, Roles & Session Security
* **Super Admin (`ADMIN_EMAIL`):** Full access to **Overview**, **Delegates**, **Manuscripts**, **QR Check-In Desk**, **Website CMS**, **Broadcast Notifications**, **Faculty Access** (create/edit/revoke faculty accounts with granular permissions), and **Activity Audit Log** (**System Activity** + **Email Delivery**).
* **Faculty Accounts:** Created by Super Admin with scoped permissions (`overview`, `delegates`, `submissions`, `checkin`, `cms`, `broadcast`, `audit`).
* **TPC Reviewer Login (`REVIEWER_EMAIL`):** Accesses **only** **Manuscripts**, **Track Breakdown (T1–T8)**, **Uploaded File Viewer/Download**, **Manuscripts Excel**, and **Reviewer Audit Trail** (cannot view delegate PII or finance data).
* **Idle Protection:** After **25 minutes** of inactivity, an amber warning banner appears with a 5-minute countdown (click **Stay Active** to continue). After **30 minutes** of inactivity, the screen locks automatically — enter your password to resume.
* **Shared Computers:** Always click **Sign Out** (icon button next to your profile in the bottom-left sidebar) when leaving a shared desk computer.

### 2. Verifying Delegate Payments & Official PDF I-Cards (Finance Desk)
1. Open the **Delegates** tab and use the **`Pending UTR`**, **`Verified UTR`**, or **`Email Verified`** filter chips.
   * **Email OTP Column:** Shows a green **`Verified`** shield badge for delegates who completed Email OTP verification, or a gray **`Legacy`** badge (`Pre-OTP record`) for older records.
2. Cross-check the 12-character **UTR / Reference Number** (and attached NEFT/UPI screenshot via **View Screenshot**) against the NSIT bank statement.
   * **Duplicate UTR Warning (⚠️):** If two delegates submit the same UTR number, the row turns light amber and shows a **⚠️** icon.
3. Click **`Pending Check`** on a single row to mark it **`UTR Verified`**.
   * **Automatic Official Receipt & PDF I-Card:** Verifying a delegate's UTR automatically emails their official payment receipt **and** attaches their personalized, cuttable A4 **Official Delegate I-Card (`.pdf`)** with their uploaded portrait photo, Pass ID, and QR code.
   * **Bulk Verify:** Tick the checkboxes on multiple verified rows and click **`Verify UTR Selected`** in the bottom bar.
4. Click **`Email Pass`** on any row or in the Detail Drawer to resend the official receipt & PDF I-Card automatically via Brevo/Resend, or **`Print Pass`** to print directly.

### 3. Reviewing Manuscripts (Technical Committee)
1. Open the **Manuscripts** tab and use the **`Submitted`**, **`Under Review`**, or **`Accepted`** filter chips (or the search box).
2. **Click any row** to open the right-side Detail Drawer and read the full abstract, author email, phone, institution, and file details.
3. Click a manuscript's status pill to cycle **Submitted → Under Review → Accepted**, or select multiple rows and click **`Mark Under Review`** / **`Accept Selected`** in the bottom bar.

### 4. Event-Day Registration Desk (QR Check-In)
1. Open the **QR Check-In Desk** tab on a laptop, tablet, or phone at the venue desk.
2. Click **Scan with Camera** to scan the delegate pass QR code directly using the device camera, or paste/type the **Pass ID** (`ETIMS27-...`) / **12-character UTR**, then mark **Day 1** and **Day 2** attendance.

### 5. Broadcast Notifications
1. Open **Broadcast Notifications** in the sidebar.
2. Choose a **Template Preset** (`Custom`, `Room Change`, `Schedule Update`, `Payment Reminder`) and **Recipient Target** (`All Registered Delegates`, `UTR Verified`, `Pending UTR`, `Faculty`, `UG Students`, or `Track T1–T8 Authors`).
3. Click the **`Sending to X of Y eligible`** pill to inspect the exact recipient list before sending.
4. Write in **Simple Text** mode (default) or switch to **HTML / CSS** mode, verify the **Live Sample Preview**, and click **Send Announcement** (capped at **50 emails per batch**; overflow queues for the next batch).
5. Review past announcements and per-recipient delivery results in **Broadcast History** (with CSV export).

### 6. Email Delivery & Failure Log + Styled Excel Reports
* **Email Delivery Sub-Tab (`Activity Audit Log → Email Delivery`):** Tracks the latest 500 emails (`Sent`, `Failed`, `Bounced`). If any email fails, a red badge appears in the sidebar — click **Retry**, **Retry All Failed**, or **Edit & Retry** to fix a typo in a delegate's email address and resend in one step.
* **Styled Excel (`.xlsx`) Exports:** Click **`Export Excel`** / **`Manuscripts Excel`** at the top (or **`Export Selected Excel`** on checked rows) to download multi-sheet `.xlsx` workbooks with Maroon/Gold headers, INR currency formatting, `SUM` totals, and a Summary sheet.

---

## Part 2: Hosting & IT Setup Guide

Both portals share **one Upstash Redis database** (`KV_REST_API_URL` and `KV_REST_API_TOKEN`) and require **Node.js >= 20**.

### Required Environment Variables (Admin Portal)
| Variable | Purpose |
| :--- | :--- |
| `ADMIN_EMAIL` | Super Admin / Secretariat login email (e.g. `admin@nsiterp.in`) |
| `ADMIN_PASSWORD` | Super Admin / Secretariat login password (or `ADMIN_PASSWORD_SHA256`) |
| `REVIEWER_EMAIL` | *(Optional)* TPC Reviewer login email (manuscripts-only access) |
| `REVIEWER_PASSWORD` | *(Optional)* TPC Reviewer login password |
| `JWT_SECRET` | Random 32+ character secret used to sign session cookies |
| `KV_REST_API_URL` | Shared Upstash Redis REST URL |
| `KV_REST_API_TOKEN` | Shared Upstash Redis REST Token |
| `BREVO_API_KEY` | *(Recommended)* Brevo API key for automatic receipts, PDF I-Cards, and Broadcasts |
| `BREVO_SENDER_EMAIL` | *(Optional)* Verified Brevo sender email (e.g. `etims2027@gmail.com`) |
| `RESEND_API_KEY` | *(Optional)* Resend API key fallback if not using Brevo |
| `OTP_FROM_EMAIL` | *(Optional)* Default sender address (`ETIMS 2027 <noreply@nsiterp.in>`) |
| `BROADCAST_FROM_EMAIL` | *(Optional)* Sender override for Broadcast Notifications (falls back to `OTP_FROM_EMAIL`) |
| `ADMIN_CORS_ORIGIN` | *(Optional)* Custom domain origin if behind a reverse proxy (e.g. `https://admin-etims2027.nsiterp.in`) |

> **Important:** In production (`NODE_ENV=production` or on Vercel), the server fails closed if `ADMIN_EMAIL`, `ADMIN_PASSWORD`, or `JWT_SECRET` is missing.

---

### Option A: Custom Domain (`nsiterp.in`) + Vercel + Upstash *(Recommended)*
1. **Upstash Database:** Create a free Redis database at `console.upstash.com` (or via Vercel **Storage**).
2. **Public Site (`etims-2027`):**
   * Root Directory: `client`
   * Connect the Upstash database (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) and email env vars (`BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `OTP_PEPPER`).
   * Add custom domain (e.g. `etims2027.nsiterp.in`) and point a `CNAME` record in DNS to `cname.vercel-dns.com`.
3. **Admin Portal (`etims-2027-admin`):**
   * Root Directory: `.`
   * Connect the **same** Upstash database (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) and email env vars.
   * Add `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `JWT_SECRET` as **Secret** environment variables.
   * Add custom domain (e.g. `admin-etims2027.nsiterp.in`) and point a `CNAME` record in DNS to `cname.vercel-dns.com`.

---

### Option B: Self-Hosting on Any Linux VPS / Node.js Server
> Basic PHP/static-only shared hosting cannot run the `/api/*` endpoints. Use any VPS or cloud host with **Node.js >= 20**.

1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/kingsksinha/etims-2027-admin.git
   cd etims-2027-admin
   npm install
   ```
2. Create a `.env` file in the project root with the required variables above (plus `PORT=3000` and `NODE_ENV=production`).
3. Build both the React frontend (`dist/`) and API handlers (`dist-api/`):
   ```bash
   npm run build
   ```
4. Start the portal (use `pm2` or `systemd` in production):
   ```bash
   NODE_ENV=production PORT=3000 npm start
   ```
5. Put **Nginx** or **Caddy** in front with HTTPS (`https://admin-etims2027.nsiterp.in` → `http://127.0.0.1:3000`).

---

### Rotating the Admin Password
* **On Vercel:** Go to **Settings → Environment Variables → `ADMIN_PASSWORD`**, save the new value, then go to **Deployments → `⋯` → Redeploy**.
* **On VPS:** Update `ADMIN_PASSWORD` in `.env` and restart the Node process (`pm2 restart etims-admin`).

---

## Infrastructure Cost Analysis

Both `etims-2027` and `etims-2027-admin` share one **Upstash Redis Free Tier** allowance (500,000 commands/mo, 256 MB storage) and **Brevo Free Tier** (300 emails/day):

| Scenario | Commands/mo | % Free Tier | Storage | Monthly Cost |
| :--- | :--- | :--- | :--- | :--- |
| Demo (20 subs) | ~545 | 0.1% | 0.07 MB | ₹0 |
| 100 papers + 150 delegates | ~3,650 | 0.7% | 0.45 MB | ₹0 |
| 300 papers + 500 delegates | ~11,250 | 2.2% | 1.30 MB | ₹0 |
| 500 papers + 800 delegates | ~19,200 | 3.8% | 2.10 MB | ₹0 |

> **Cost Guarantee:** Even at projected conference scale, Redis, Vercel hosting, and Brevo (within 300 emails/day) remain **₹0 / month**.
