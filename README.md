# Portfolio Backend

Express.js (ES Modules) backend service for the developer portfolio, providing:

- **Contact Form Email Delivery** via [Resend](https://resend.com/) (`POST /send`)
- **Portfolio Visit & Engagement Analytics** stored in JSON (`data/analytics-store.json`) under `/api/analytics`
- **Health Check** endpoint (`GET /`)
- **CORS** support for deployed portfolio origins and local development

---

## Tech Stack

- **Runtime:** Node.js (ES Modules, `"type": "module"`)
- **Framework:** Express `^4.21.2`
- **Email Service:** Resend (`resend`)
- **Middleware & Utilities:** `cors`, `dotenv`

> Note: `package.json` also lists `@sendgrid/mail`, `body-parser`, and `nodemailer`, though the active mail handler in `server.js` uses `resend` and Express's built-in `express.json()` middleware.

---

## Project Structure

```text
portfolio-Backend/
├── data/
│   └── analytics-store.json   # Persisted analytics data (gitignored, auto-created)
├── routes/
│   └── analyticsRoutes.js     # Visit, activity, and protected engagement endpoints
├── .env                       # Local environment variables (gitignored)
├── .env.example               # Sample environment configuration
├── .gitignore
├── package.json
├── README.md
└── server.js                  # Express app entry point, CORS, /send, and health route
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the project root with the following variables:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | Port the HTTP server listens on |
| `RESEND_API_KEY` | Yes (for `/send`) | — | Resend API key used to send contact form emails |
| `RECEIVER_EMAIL` | Yes (for `/send`) | Falls back to `EMAIL_USER` | Destination email address (must be verified in Resend when using `onboarding@resend.dev`) |
| `EMAIL_USER` | No | — | Fallback recipient email if `RECEIVER_EMAIL` is not set |
| `FRONTEND_ORIGIN` | No | — | Comma-separated list of additional allowed CORS origins |
| `ANALYTICS_ADMIN_KEY` | Yes (for `/api/analytics/engagement`) | — | Secret key validated against the `x-analytics-key` request header |

Example `.env`:

```env
PORT=5000
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxx
RECEIVER_EMAIL=your-verified-email@example.com
FRONTEND_ORIGIN=https://dineshkumar-mb-devportfolio.vercel.app
ANALYTICS_ADMIN_KEY=your-secret-analytics-key
```

### 3. Start the Server

```bash
npm start
```

The server starts on `http://localhost:5000` (or the configured `PORT`).

---

## API Reference

### Health Check

#### `GET /`

Returns a plain-text status message confirming the backend is running.

- **Response (`200 OK`):**
  ```text
  Portfolio Backend is running and healthy! ✔
  ```

---

### Contact Form

#### `POST /send`

Sends a contact form submission to the configured `RECEIVER_EMAIL` (or `EMAIL_USER`) via Resend (`from: onboarding@resend.dev`, `replyTo: email`).

- **Request Body (`application/json`):**
  ```json
  {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "message": "Hello, I would like to connect!"
  }
  ```
- **Responses:**
  - `200 OK`: `{ "success": true, "message": "Message sent successfully!" }`
  - `400 Bad Request`: `{ "success": false, "error": "Missing required fields: name, email, and message are all required." }`
  - `502 Bad Gateway`: `{ "success": false, "error": "Failed to send email. ..." }`

---

### Analytics (`/api/analytics`)

Analytics metrics are persisted to `data/analytics-store.json` (debounced writes every `500ms`) with an in-memory active session window of 5 minutes and a rolling cap of 500 `recentVisits` and 500 `recentActivities`.

#### `GET /api/analytics/visits`

Returns a public summary of visit statistics without PII.

- **Response (`200 OK`):**
  ```json
  {
    "totalVisits": 120,
    "uniqueVisitors": 85,
    "todayVisits": 4,
    "activeVisitors": 1
  }
  ```

#### `POST /api/analytics/visit`

Records a visitor session and device/traffic metadata, and updates active session tracking.

- **Request Body (`application/json`):**
  ```json
  {
    "visitorId": "vis_123",
    "sessionId": "sess_456",
    "isReturning": false,
    "isNewSession": true,
    "path": "/",
    "metadata": {
      "deviceType": "desktop",
      "browser": "Chrome",
      "os": "Windows",
      "viewport": "1920x1080",
      "referrerDomain": "direct",
      "utm_source": "linkedin",
      "utm_medium": "social",
      "utm_campaign": "portfolio",
      "timezone": "Asia/Kolkata"
    },
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
  ```
- **Response (`200 OK`):** `{ "success": true, "totalVisits": ..., "uniqueVisitors": ..., "todayVisits": ..., "activeVisitors": ... }`

#### `POST /api/analytics/activity`

Records engagement events such as `section_viewed` and `portfolio_screen_engagement` (active time, scroll depth, and per-section dwell seconds).

- **Request Body (`application/json`):**
  ```json
  {
    "visitorId": "vis_123",
    "sessionId": "sess_456",
    "event": "portfolio_screen_engagement",
    "path": "/",
    "properties": {
      "activeTimeSeconds": 45,
      "maxScrollDepth": 80,
      "sectionDwellSeconds": {
        "hero": 10.5,
        "projects": 25.0
      }
    },
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
  ```
- **Response (`200 OK`):** `{ "success": true }`

#### `GET /api/analytics/engagement`

Protected endpoint returning full engagement insights, breakdowns (devices, browsers, OS, referrers, UTM sources, countries, paths, daily visits), recent visits (latest 50), and recent activities (latest 100).

- **Headers:**
  - `x-analytics-key`: Must match `ANALYTICS_ADMIN_KEY`
- **Responses:**
  - `200 OK`: Full analytics payload
  - `401 Unauthorized`: `{ "error": "Invalid admin key." }`
  - `503 Service Unavailable`: `{ "error": "Admin analytics key is not configured on the server (set ANALYTICS_ADMIN_KEY)." }`

---

## CORS Configuration

`server.js` configures CORS for `GET`, `POST`, and `OPTIONS` requests with allowed headers `Content-Type`, `Authorization`, and `x-analytics-key` (`credentials: true`). Built-in origins include `*`, the deployed portfolio URLs (`vercel.app`, `netlify.app`), local dev servers (`localhost:5173`, `localhost:3000`, `127.0.0.1:5173`, `127.0.0.1:3000`), plus any origins specified via `FRONTEND_ORIGIN`.
