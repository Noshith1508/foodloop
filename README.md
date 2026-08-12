# FoodLoop — Intelligent Surplus Food Rescue & Redistribution Platform

Connects canteens/restaurants/hostels (**donors**) with verified **NGOs** and **volunteers**,
using a weighted smart-matching + urgency algorithm, QR-based pickup verification, and a
live impact dashboard.

## Tech stack (deliberately simple — zero build tools, zero native dependencies)

- **Backend:** Node.js + Express
- **Storage:** A single JSON file (`data/db.json`), read/written through `db.js`.
  No database server to install — this avoids native-module compile issues on hackathon
  day. Swap for Postgres/MongoDB later; the `db.js` interface is the only place you'd touch.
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

This installs 5 lightweight packages (express, bcryptjs, qrcode, cors, nanoid) — no
native compilation, so it's fast and reliable on Windows/Mac/Linux alike.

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

To reset all data (start fresh before your live demo): delete `data/db.json` and restart
the server — it recreates an empty database automatically.

---

## 4. How the app is organized

```
foodloop/
├── app.js                  The Express app (routes + middleware) — shared by both entry points below
├── server.js               Local dev entry point (`npm start`) — imports app.js and listens on a port
├── api/index.js             Vercel serverless entry point — imports the same app.js
├── vercel.json              Routes all /api/* requests to api/index.js on Vercel
├── db.js                   JSON file "database" (read/write helpers)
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

Render runs your app as a real, always-on process — meaning it uses the exact same
`data/db.json` file storage as your local machine, with **zero code changes** and no
risk of data disappearing mid-demo.

1. Push this project to GitHub (create a repo, then `git init`, `git add .`, `git commit`,
   `git remote add origin <your-repo-url>`, `git push -u origin main`).
2. Go to **https://render.com** → sign up/log in → **New +** → **Web Service**
3. Connect your GitHub repo
4. Settings:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** Free
5. Click **Create Web Service** — you'll get a live URL like `https://foodloop.onrender.com`

Note: on Render's free tier the service sleeps after 15 minutes of inactivity and takes
~30–60 seconds to wake up on the next request — open the link a minute before you go on
stage so it's already warm.

### Option B — Vercel (good for a shareable link, not for the live demo itself)

This project includes `vercel.json` and an `/api/index.js` entry point so it deploys
cleanly to Vercel. **Important limitation:** Vercel runs your backend as serverless
functions with no persistent filesystem, so donation data is written to a temporary
`/tmp` location that **is not guaranteed to persist** between requests or across
scale-out — fine for showing off a live link, not reliable for a real multi-role demo
in front of judges.

1. Push this project to GitHub
2. Go to **https://vercel.com** → sign up/log in with GitHub → **Add New...** → **Project**
3. Import your `foodloop` repo
4. Framework preset: **Other** (Vercel auto-detects this — no changes needed)
5. Leave build settings as default (no build command needed) → **Deploy**
6. You'll get a live URL like `https://foodloop-yourname.vercel.app`

If you want Vercel to be fully reliable too, swap `db.js` for a real hosted database
(e.g. a free MongoDB Atlas cluster or Vercel Postgres) — ask if you want help with that
migration.

## 10. Where to go next (for your "Future Scope" slide in Round 2)

- Replace the JSON file with Postgres/MongoDB for concurrent multi-user reliability.
- Real authentication (JWT/session cookies) instead of the demo's localStorage approach.
- WhatsApp/SMS integration so low-tech NGOs don't need to open a web app.
- Automatic expiry handling: if no NGO accepts before "available until", re-notify the
  next-ranked match or alert the donor.
- Native camera-based QR scanning (e.g. the `html5-qrcode` library) instead of manual code
  entry — the QR already encodes the data needed; this demo enters the code manually to
  avoid requiring camera permissions during a live demo.
- Real emissions-factor sourcing (cite an actual study) instead of the labeled estimate
  used here, if you want to make stronger environmental claims.
