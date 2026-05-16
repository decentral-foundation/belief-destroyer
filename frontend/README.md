# Belief Destroyer — Frontend

React + Vite frontend. In development it proxies `/api` and `/auth` to `localhost:7575`. In production (Vercel) it talks directly to the AWS-hosted backend over HTTPS.

---

## Local development

```bash
npm install
npm run dev        # starts at http://localhost:5173
```

The `vite.config.js` proxy forwards API calls to `http://localhost:7575`, so the backend must be running locally too.

---

## Deploying to Vercel + AWS

### Overview

```
Browser → Vercel (frontend) → AWS EC2/App Runner (backend :7575)
```

Because Vercel and AWS are on different domains, two things must change from the local setup:

1. The frontend must call the backend by its full HTTPS URL (not a relative `/api` path).
2. The backend must allow cross-origin requests from the Vercel domain and use secure, cross-site cookies.

---

### Step 1 — Update `src/api.js`

Add a `BASE` prefix so requests go to the real backend in production:

```js
const BASE = import.meta.env.VITE_API_URL || '';

async function json(res) { ... }   // unchanged

export const api = {
  getSets:      ()  => fetch(`${BASE}/api/sets`).then(json),
  createSet:    (name, repsRequired) =>
    fetch(`${BASE}/api/sets`, { method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, repsRequired }) }).then(json),
  deleteSet:    (id) => fetch(`${BASE}/api/sets/${id}`, { method: 'DELETE', credentials: 'include' }),
  addBelief:    (setId, limitingBelief, empoweringReframe) =>
    fetch(`${BASE}/api/sets/${setId}/beliefs`, { method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ limitingBelief, empoweringReframe }) }).then(json),
  deleteBelief: (id) => fetch(`${BASE}/api/beliefs/${id}`, { method: 'DELETE', credentials: 'include' }),
  submitRep:    (beliefId, typedText) =>
    fetch(`${BASE}/api/beliefs/${beliefId}/reps`, { method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ typedText }) }).then(json),
  getMe:  ()  => fetch(`${BASE}/api/auth/me`, { credentials: 'include' }).then(json),
  logout: ()  => fetch(`${BASE}/api/auth/logout`, { method: 'POST', credentials: 'include' }).then(json),
};
```

> `credentials: 'include'` is required on every fetch so the session cookie is sent cross-origin.

---

### Step 2 — Update the backend for cross-origin use

Add the `cors` package and update cookie settings in `backend/server.js`:

```bash
cd ../backend && npm install cors
```

At the top of `server.js`, after `const FRONTEND_URL = ...`:

```js
const cors = require('cors');

app.use(cors({
  origin: FRONTEND_URL,      // e.g. https://your-app.vercel.app
  credentials: true,         // required for cookies to work cross-origin
}));
```

Update the session cookie so it works over HTTPS cross-site:

```js
cookie: {
  secure: process.env.NODE_ENV === 'production',  // HTTPS only in prod
  httpOnly: true,
  maxAge: 30 * 24 * 60 * 60 * 1000,
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',  // 'none' required for cross-site
}
```

---

### Step 3 — Deploy the backend to AWS

Any AWS compute works. The simplest options:

#### Option A — EC2 (manual, full control)

1. Launch an EC2 instance (Ubuntu, t3.micro is fine to start).
2. Open port **7575** (or **443** if you put it behind nginx) in the Security Group inbound rules.
3. SSH in, install Node 20+, clone the repo, `cd backend && npm install`.
4. Set environment variables (see below) — use a `.env` file or `export` them in your shell.
5. Run with a process manager so it survives reboots:
   ```bash
   npm install -g pm2
   pm2 start server.js --name belief-backend
   pm2 save && pm2 startup
   ```
6. Point a domain/subdomain at the instance's public IP and add an SSL certificate (use nginx + Certbot, or an AWS ALB).

#### Option B — AWS App Runner (easiest, no server management)

1. Push the `backend/` folder to a GitHub repo (or build a Docker image).
2. In the AWS Console → App Runner → Create service → connect your repo.
3. Set the port to `7575` and add environment variables (see below).
4. App Runner gives you an HTTPS URL automatically — use that as `VITE_API_URL`.

---

### Step 4 — Set environment variables

**On AWS (backend):**

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `SESSION_SECRET` | a long random string |
| `FRONTEND_URL` | `https://your-app.vercel.app` |
| `GOOGLE_CLIENT_ID` | from Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | from Google Cloud Console |
| `GOOGLE_CALLBACK_URL` | `https://your-backend-domain.com/auth/google/callback` |

**On Vercel (frontend):**

| Variable | Value |
|---|---|
| `VITE_API_URL` | `https://your-backend-domain.com` (no trailing slash) |

In the Vercel dashboard: Project → Settings → Environment Variables.

---

### Step 5 — Update Google OAuth in Google Cloud Console

The callback URL must be whitelisted:

1. Go to [console.cloud.google.com](https://console.cloud.google.com) → APIs & Services → Credentials.
2. Open your OAuth 2.0 Client ID.
3. Under **Authorized redirect URIs**, add:
   ```
   https://your-backend-domain.com/auth/google/callback
   ```
4. Under **Authorized JavaScript origins**, add:
   ```
   https://your-app.vercel.app
   ```

---

### Step 6 — Deploy to Vercel

```bash
npm install -g vercel
vercel --prod
```

Or connect the GitHub repo in the Vercel dashboard and it will auto-deploy on push.

Vercel auto-detects Vite. No extra config needed — the `VITE_API_URL` environment variable you set in the dashboard is injected at build time.

---

### How it all connects

```
User's browser
  │
  ├─ GET https://your-app.vercel.app  →  Vercel serves the built React app
  │
  └─ fetch("https://your-backend-domain.com/api/sets", { credentials: 'include' })
       │
       └─ AWS backend receives the request
            - CORS header allows the Vercel origin
            - Session cookie travels with the request (credentials: include + sameSite: none + secure)
            - Response goes back to the browser
```

The Vite dev proxy is only active locally (`npm run dev`) and has no effect in production.
