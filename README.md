# FoodLoop — Intelligent Surplus Food Rescue & Redistribution Platform

Connects canteens/restaurants/hostels (**donors**) with verified **NGOs** and **volunteers**,
using a weighted smart-matching + urgency algorithm, QR-based pickup verification, and a
live impact dashboard.

## Tech stack (zero frontend build tools)

- **Backend:** Node.js + Express
- **Storage:** Local development uses `data/db.json`. Vercel uses PostgreSQL configured
  with `DATABASE_URL`; it stores app state in a JSONB row and wraps updates in transactions
  so data persists across serverless function invocations.
- **Frontend:** Plain HTML/CSS/JS (no React/build step) — open it, it just works.
- **QR codes:** `qrcode` npm package (generates a real scannable QR encoding the pickup code).
- **Passwords:** hashed with `bcryptjs`.

> **Note on auth:** login is simplified for a hackathon demo — it returns the user object
> directly instead of issuing a signed session/JWT, and the frontend just remembers it in
> `localStorage`. This is fine for a live demo but is **not** production-grade auth. If a
> judge asks about it, say so directly — it shows you understand the trade-off, not that you
> missed it.

---

## 1. Prerequisites

Install **Node.js 18 or newer**: https://nodejs.org (LTS version is fine).
Check it's installed:

```bash
node -v
npm -v
```

## 2. Setup (one time)

```bash
cd foodloop
npm install
```

This installs the app dependencies, including the PostgreSQL client used by deployments.

## 3. Run it

```bash
npm start
```

You'll see:

```
FoodLoop server running:  http://localhost:3000
```

Open **http://localhost:3000** in your browser. That's it — frontend and backend are
served from the same process.

To stop the server: `Ctrl + C` in the terminal.

To reset local data (start fresh before your live demo): delete `data/db.json` and restart
the server — it recreates an empty database automatically. PostgreSQL storage is initialized
automatically on first request.

---

## 4. How the app is organized

```
foodloop/
├── app.js                  The Express app (routes + middleware) — shared by both entry points below
├── server.js               Local dev entry point (`npm start`) — imports app.js and listens on a port
├── api/index.js             Vercel serverless entry point — imports the same app.js
├── vercel.json              Routes all /api/* requests to api/index.js on Vercel
├── db.js                   Local JSON / hosted PostgreSQL storage adapter
├── matching.js              Smart matching + urgency scoring algorithm
├── data/db.json             Your local data (auto-created, git-ignored)
├── routes/
│   ├── auth.js              Register / login / list users by role
│   ├── food.js               Post food, matching, accept, assign, verify pickup
│   └── impact.js             Impact dashboard stats
└── public/                  Frontend (static, no build step)
    ├── index.html            Landing + login/register
    ├── donor.html             Post surplus food + track donations
    ├── ngo.html                Browse & accept matched donations, verify pickup
    ├── volunteer.html           View assigned pickups, confirm delivery
    ├── admin.html               Public live impact dashboard
    ├── css/style.css            Design tokens & shared styles
    └── js/app.js                Shared frontend helpers (session, API calls, toasts)
```

## 5. The matching algorithm (`matching.js`)

For each open donation, every registered NGO gets a **match score (0–100%)**:

| Factor | Weight | How it's computed |
|---|---|---|
| Distance | 30% | Haversine distance between donor & NGO coordinates, normalized over a 15 km range |
| Time urgency | 25% | Minutes remaining until "available until", normalized over a 3-hour window |
| NGO capacity | 20% | How well the NGO's stated meal capacity covers the donated quantity |
| Food compatibility | 15% | Whether the NGO accepts that food type (or accepts "all") |
| Pickup availability | 10% | Whether the NGO has toggled itself as currently available |

The donation itself also gets an **urgency badge** (🔴 Critical ≤30 min / 🟠 High ≤90 min /
🟢 Normal), independent of any single NGO, so donors and NGOs both see what's time-sensitive
at a glance.

## 6. End-to-end workflow

```
Donor posts food → FoodLoop ranks NGOs by match score
   → NGO accepts → pickup code + QR generated
   → NGO optionally assigns a volunteer
   → Volunteer/NGO enters the code shown on the QR to verify pickup
   → Status → Completed → counted in the Impact Dashboard
```

## 7. Suggested demo script (fits a 2–3 min Round 1 slot)

1. **Register a donor** ("Block A Canteen") — mention this represents any canteen/restaurant.
2. **Register an NGO** with a nearby lat/lng and capacity — mention NGOs are verified
   partners, not random individuals (a deliberate safety/operational choice).
3. Log in as the donor, **post a surplus food item** with a short "available until" window
   (e.g. 20 minutes from now) — point out the **live match score breakdown** that appears
   instantly (distance / urgency / capacity / compatibility).
4. Switch to the NGO account, show the donation **ranked in the available list with its
   match %**, click **Accept** — a **pickup code + QR** is generated.
5. **Assign a volunteer** (optional) from the dropdown.
6. Enter the pickup code to **verify pickup** — status flips to Completed.
7. Open the **Impact Dashboard** (`/admin.html`, no login needed) — show the meals-rescued
   counter update live, and point out the estimate methodology is transparently labeled
   ("estimated," not asserted fact).

## 8. Getting real coordinates for the demo

For the `lat` / `lng` fields when registering: open Google Maps, right-click a location,
click the coordinates at the top of the context menu to copy them (format: `lat, lng`).
Use two points a few km apart so the distance scoring visibly matters in the match score.

## 9. Deploying it online

### Option A — Render (recommended for your live judged demo)

For durable data on Render, use the PostgreSQL `DATABASE_URL` setup described below.
Alternatively, attach a persistent disk and set `FOODLOOP_DB_FILE` to a path on that
disk; the default instance filesystem is not durable across restarts.

1. Push this project to GitHub (create a repo, then `git init`, `git add .`, `git commit`,
   `git remote add origin <your-repo-url>`, `git push -u origin main`).
2. Go to **https://render.com** → sign up/log in → **New +** → **Web Service**
3. Connect your GitHub repo
4. Settings:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** choose one that supports your app's requirements
5. Click **Create Web Service** — you'll get a live URL like `https://foodloop.onrender.com`

Note: on Render's free tier the service sleeps after 15 minutes of inactivity and takes
~30–60 seconds to wake up on the next request — open the link a minute before you go on
stage so it's already warm.

### Option B — Vercel

This project includes `vercel.json` and an `/api/index.js` entry point so it deploys
cleanly to Vercel. Vercel's function filesystem is temporary, so a PostgreSQL database is
required for accounts and donations to persist between requests.

1. Create a PostgreSQL database with a provider such as Supabase or Neon.
2. Copy the provider's pooled connection string with SSL enabled.
3. In Vercel, open **Project Settings → Environment Variables** and add `DATABASE_URL`
   with that connection string. Do not commit the connection string.
4. Import this GitHub repository as a Vercel project, or redeploy the existing project.
   Framework preset: **Other**; no build command is needed.
5. Deploy. The app creates its `foodloop_state` table automatically on first database
   access. `/api/health` checks database connectivity.

The hosted database starts empty; local `data/db.json` is intentionally not uploaded or
automatically imported. Register demo accounts after deployment.

The current PostgreSQL adapter serializes state changes in one JSONB row. This preserves
the existing API behavior and prevents lost updates for a small demo. For higher traffic,
move users and food posts into normalized tables.

## 10. Where to go next (for your "Future Scope" slide in Round 2)

- Real authentication (JWT/session cookies) instead of the demo's localStorage approach.
- WhatsApp/SMS integration so low-tech NGOs don't need to open a web app.
- Automatic expiry handling: if no NGO accepts before "available until", re-notify the
  next-ranked match or alert the donor.
- Native camera-based QR scanning (e.g. the `html5-qrcode` library) instead of manual code
  entry — the QR already encodes the data needed; this demo enters the code manually to
  avoid requiring camera permissions during a live demo.
- Real emissions-factor sourcing (cite an actual study) instead of the labeled estimate
  used here, if you want to make stronger environmental claims.
