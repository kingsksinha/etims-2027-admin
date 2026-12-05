# ETIMS 2027 — Secretariat Admin Portal Guide

This guide covers both **daily operations** (for the Organizing Committee, Finance Desk, and Convenors) and **hosting/deployment** (for the IT team on Vercel, a custom `nsiterp.in` domain, or a self-hosted Node.js server).

---

## Part 1: Daily Operations Guide (Organizing Committee & Finance Desk)

You do **not** need GitHub, Vercel, or any coding tools for daily conference work. Just open your Admin Portal URL in any browser and sign in with your Secretariat email and password.

### 1. Signing In, Roles & Session Security
* **Secretariat / Finance Login (`ADMIN_EMAIL`):** Accesses **Delegates & Finance**, **Revenue Analytics**, **Event-Day QR Check-In**, **Finance CSV**, and **Activity Audit Trail**.
* **TPC Reviewer Login (`REVIEWER_EMAIL`):** Accesses **only** **Manuscripts**, **Track Breakdown (T1–T8)**, **Uploaded File Viewer/Download**, **Manuscripts CSV**, and **Reviewer Audit Trail** (cannot view delegate PII or finance data).
* **Idle Protection:** After **25 minutes** of inactivity, an amber warning banner appears with a 5-minute countdown (click **Stay Active** to continue). After **30 minutes** of inactivity, the screen locks automatically — enter your password to resume.
* **Shared Computers:** Always click **Sign Out** in the top-right corner when leaving a shared desk computer.

### 2. Verifying Delegate Payments (Finance Desk)
1. Open the **Delegates & Finance** tab and use the **`Pending UTR`**, **`Verified UTR`**, or **`Email Verified`** filter chips.
   * **Email OTP Column:** Shows a green **`Verified`** shield badge for delegates who completed Email OTP verification (with the `emailVerifiedAt` timestamp in the Detail Drawer and **`Email Verified`** column in Finance CSV), or a gray **`Legacy`** badge (`Pre-OTP record` tooltip) for older records.
2. Cross-check the 12-character **UTR / Reference Number** against the NSIT bank statement.
   * **Duplicate UTR Warning (⚠️):** If two delegates submit the same UTR number, the row turns light amber and shows a **⚠️** icon. Hover over the icon (or click the row) to see which Delegate IDs share that UTR before approving.
3. Click **`Pending Check`** on a single row to mark it **`UTR Verified`**.
   * **Bulk Verify:** Tick the checkboxes on multiple verified rows and click **`Verify UTR Selected`** in the bottom bar.
4. Click **`Email Pass`** to open a pre-filled confirmation email to the delegate, or **`Print`** to print/save their official QR pass.

### 3. Reviewing Manuscripts (Technical Committee)
1. Open the **Manuscripts** tab and use the **`Submitted`**, **`Under Review`**, or **`Accepted`** filter chips (or the search box).
2. **Click any row** to open the right-side Detail Drawer and read the full abstract, author email, phone, institution, and file details.
3. Click a manuscript's status pill to cycle **Submitted → Under Review → Accepted**, or select multiple rows and click **`Mark Under Review`** / **`Accept Selected`** in the bottom bar.

### 4. Event-Day Registration Desk (QR Check-In)
1. Open the **Event-Day QR Check-In** tab on a laptop, tablet, or phone at the venue desk.
2. Click **Scan with Camera** to scan the delegate pass QR code directly using the device camera, or paste/type the **Pass ID** (`ETIMS27-...`) / **12-character UTR**, then mark **Day 1** and **Day 2** attendance.

### 5. Excel Reports & Activity Audit Trail
* **Export CSV:** Click **`Manuscripts CSV`** or **`Finance CSV`** at the top for the full dataset, or select specific rows and click **`Export Selected CSV`**.
* **Activity Audit Trail:** Click the **Activity Audit Trail** bar below the KPI cards to view a timestamped log of who verified UTRs, changed paper statuses, exported CSVs, or signed in/out.

---

## Part 2: Hosting & IT Setup Guide

Both portals share **one Upstash Redis database** (`KV_REST_API_URL` and `KV_REST_API_TOKEN`) and require **Node.js >= 20**.

### Required Environment Variables (Admin Portal)
| Variable | Purpose |
| :--- | :--- |
| `ADMIN_EMAIL` | Secretariat / Finance login email (e.g. `admin@nsiterp.in`) |
| `ADMIN_PASSWORD` | Secretariat / Finance login password (use a strong password) |
| `REVIEWER_EMAIL` | *(Optional)* TPC Reviewer login email (manuscripts-only access) |
| `REVIEWER_PASSWORD` | *(Optional)* TPC Reviewer login password |
| `JWT_SECRET` | Random 32+ character secret used to sign session cookies |
| `KV_REST_API_URL` | Shared Upstash Redis REST URL |
| `KV_REST_API_TOKEN` | Shared Upstash Redis REST Token |
| `ADMIN_CORS_ORIGIN` | *(Optional)* Custom domain origin if behind a reverse proxy (e.g. `https://admin-etims2027.nsiterp.in`) |

> **Important:** In production (`NODE_ENV=production` or on Vercel), the server fails closed if `ADMIN_EMAIL`, `ADMIN_PASSWORD`, or `JWT_SECRET` is missing.

---

### Option A: Custom Domain (`nsiterp.in`) + Vercel + Upstash *(Recommended)*
1. **Upstash Database:** Create a free Redis database at `console.upstash.com` (or via Vercel **Storage**).
2. **Public Site (`etims-2027`):**
   * Root Directory: `client`
   * Connect the Upstash database (`KV_REST_API_URL`, `KV_REST_API_TOKEN`).
   * Add custom domain (e.g. `etims2027.nsiterp.in`) and point a `CNAME` record in DNS to `cname.vercel-dns.com`.
3. **Admin Portal (`etims-2027-admin`):**
   * Root Directory: `.`
   * Connect the **same** Upstash database (`KV_REST_API_URL`, `KV_REST_API_TOKEN`).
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
2. Create a `.env` file in the project root with the 5 required variables above (plus `PORT=3000` and `NODE_ENV=production`).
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

Both `etims-2027` and `etims-2027-admin` share one **Upstash Redis Free Tier** allowance:
* **Commands:** 500,000 / month
* **Storage:** 256 MB (250 MB effective free tier)
* **Bandwidth:** 10 GB / month

| Scenario | Commands/mo | % Free Tier | Storage | Monthly Cost |
| :--- | :--- | :--- | :--- | :--- |
| Demo (20 subs) | ~545 | 0.1% | 0.07 MB | ₹0 |
| 100 papers + 150 delegates | ~3,650 | 0.7% | 0.20 MB | ₹0 |
| 300 papers + 500 delegates | ~11,250 | 2.2% | 0.51 MB | ₹0 |
| 500 papers + 800 delegates | ~19,200 | 3.8% | 0.80 MB | ₹0 |

> **Cost Guarantee:** Even at 10× projected scale, usage remains under 40% of free allowance. Zero recurring infrastructure cost for NSIT.

### Anti-Polling & Quota Safeguards
* **Zero background polling:** Public status checks (`SubmissionPage.tsx`) only query `/api/contact` on explicit button/pill click, and Admin cloud refresh is strictly manual or post-mutation.
* **Server-side rate limiting:** `/api/contact` enforces per-IP limits (`POST`: 10/min, `GET`: 60/min, `PATCH`: 20/min) returning `429` with `Retry-After`.
* **Client-side `guardedFetch` (`src/utils/apiGuard.ts`):** Provides 2-second in-flight `GET` deduplication, 8-second `AbortController` timeouts, exponential backoff on `429`/`5xx`, and a 30-second circuit breaker after 3 consecutive failures.

> **Warning:** Never introduce sub-30s polling intervals. A 1-second poll would consume 7.7M commands/month (1555% of free tier).
