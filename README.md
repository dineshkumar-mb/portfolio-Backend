# Portfolio Backend

Express.js backend powering the contact form email service (via **Resend**) and **Portfolio Visits & Screen Engagement Analytics** for [Dinesh Kumar M B's Developer Portfolio](https://dineshkumar-mb-devportfolio.vercel.app/).

## ✨ Features

- **Contact Form Email API (`POST /send`):** Sends portfolio contact inquiries via Resend with CORS protection and validation.
- **Public Live Visit Counter (`GET /api/analytics/visits`):** Serves aggregate visit metrics (`totalVisits`, `uniqueVisitors`, `todayVisits`, `activeVisitors`) without exposing private visitor details.
- **Visit & Visitor Metadata Tracking (`POST /api/analytics/visit`):** Logs session visits, returning visitors, device type, browser, OS, viewport, referrer domain, UTM parameters, and country/timezone.
- **Screen Engagement & Activity Tracking (`POST /api/analytics/activity`):** Aggregates section views, active dwell time per section, scroll depth, and high-intent user interactions.
- **Protected Admin Insights API (`GET /api/analytics/engagement`):** Returns full analytics breakdowns and recent activity logs, secured with timing-safe comparison against `ANALYTICS_ADMIN_KEY` via the `x-analytics-key` header.

## 🛠️ Tech Stack

- **Runtime & Framework:** Node.js (ESM), Express.js
- **Email Provider:** Resend (`resend`)
- **Middleware & Config:** `cors`, `dotenv`
- **Storage:** File-backed JSON store (`data/analytics-store.json`, gitignored)

## 📡 API Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Health check |
| `POST` | `/send` | Public | Sends contact form email (`name`, `email`, `message`) |
| `GET` | `/api/analytics/visits` | Public | Returns `{ totalVisits, uniqueVisitors, todayVisits, activeVisitors }` |
| `POST` | `/api/analytics/visit` | Public | Records visit & visitor metadata |
| `POST` | `/api/analytics/activity` | Public | Records screen engagement & interaction events |
| `GET` | `/api/analytics/engagement` | `x-analytics-key` | Returns full engagement breakdown & recent logs |

## ⚙️ Environment Variables

Create a `.env` file in the root (never commit `.env`):

```env
PORT=5000
RECEIVER_EMAIL=your-verified-email@example.com
RESEND_API_KEY=your-resend-api-key
FRONTEND_ORIGIN=https://dineshkumar-mb-devportfolio.vercel.app
ANALYTICS_ADMIN_KEY=your-strong-admin-password
```

- `ANALYTICS_ADMIN_KEY` is **required** for `GET /api/analytics/engagement` (and for unlocking `/admin/analytics` in the portfolio UI). If unset, the endpoint returns `503`.
- On **Render**, set the same environment variables under **Dashboard → Web Service → Environment**.

## 🚀 Running Locally

```bash
npm install
npm start
```

> **Note on Persistence:** Analytics data is persisted to `data/analytics-store.json`. On Render's free tier without a persistent disk or external database, local JSON files reset when the service restarts or redeploys.

## 📂 Project Structure

- `server.js` — Express entry point, CORS configuration, `/send` route, and `/api/analytics` mount.
- `routes/analyticsRoutes.js` — Analytics endpoints, active session tracking, and admin key verification.
- `.gitignore` — Excludes `node_modules`, `.env`, `.env.example`, and `data/`.
