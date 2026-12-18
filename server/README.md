# ghostframe-admin-api

Visitor tracking, anonymous desktop app events, and the admin dashboard for the
GhostFrame landing site. This is a separate Node/Express service: the landing
site stays a static Astro build.

## What it tracks

- **Site visitors** (`POST /api/track`, called from every landing page via the
  beacon in `src/layouts/BaseLayout.astro`): IP (best-effort geolocated to
  country/region/city/ISP, plus a free VPN/hosting heuristic via ip-api.com),
  page path, referrer, user agent, and an anonymous per-browser visitor id
  (random UUID in `localStorage`, no tracking cookies).
- **Download starts** (`POST /api/download`, sent when the
  `/download/windows/` hand-off page starts the installer, including retries):
  same visitor id, IP, and country.
- **Desktop app events** (`POST /api/app/ping`, sent by
  `src/ghostframe/desktop/telemetry.py` in the main repo): an anonymous
  per-install id generated on first run, event type (`install` / `launch` /
  `activity`), app version, OS version, CPU model, GPU model, and RAM. No
  images, file names, prompts, or output paths are sent.
  - Disable in the app with `GHOSTFRAME_NO_TELEMETRY=1`.
  - Override the endpoint with `GHOSTFRAME_TELEMETRY_URL` (set it to an empty
    string to disable, or to a local URL for testing).

**VPN detection caveat**: free tier, best-effort only. `ip-api.com` flags known
proxy/hosting IP ranges; it does **not** reliably catch a real residential VPN
exit on a consumer ISP. Treat the "VPN/hosting" numbers in the dashboard as a
floor, not an exact count.

## Admin dashboard

Open `/ghostframemedia-admin` after signing in. Time filters: 24h, 7d, 30d,
90d, all. The page shows:

- Stat cards: page views, unique visitors, downloads, installs, app activity
  events, and VPN/hosting share.
- Daily traffic (up to 30 days) with a small bar per day.
- Top pages, top referrers, and top countries.
- Recent downloads and recent site visitors (last 50).
- Recent app activity (last 50), with version, OS, CPU/GPU, RAM, and country.

There is a one-time setup page, password login (bcrypt), 7-day HTTP-only
session cookie, and per-IP rate limits on login/setup.

## Local development

```bash
npm install
npm run dev
```

`src/env.js` loads `server/.env` automatically when it exists (real process env
vars win). With no `TURSO_DATABASE_URL`, the service falls back to a local
`local.db` SQLite file via libSQL.

Visit `http://localhost:8787/ghostframemedia-admin/setup` to create the first
admin account (one-time; the setup page redirects to `/login` once an account
exists).

For local beacon tests from the Astro dev server (`http://localhost:4321`), set
`PUBLIC_ADMIN_API_URL=http://localhost:8787` in `landing/.env` and include
`http://localhost:4321` in `ALLOWED_ORIGIN` in `server/.env`.

## Production setup (one-time)

1. **Database**: this repo expects a free [Turso](https://turso.tech) database.
   Set `TURSO_DATABASE_URL` (from `turso db show <name> --url`) and
   `TURSO_AUTH_TOKEN` (from `turso db tokens create <name>`).
2. **Render web service**: `render.yaml` declares the `ghostframe-media` Render
   web service (`rootDir: server`, health check `/healthz`). Its address is the
   Render HTTPS URL `https://ghostframe-media.onrender.com`.
   No custom domain or DNS record is needed. Set on Render:
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` — from step 1.
   - `ALLOWED_ORIGIN` — `https://www.ghostframe.media` (the static site that
     sends the browser beacons). Comma-separate if you add more origins.
3. **Landing static site**: `PUBLIC_ADMIN_API_URL` defaults to
   `https://ghostframe-media.onrender.com` (and `render.yaml` sets it). Redeploy
   the static site after changing env vars. Set it to an empty string to
   disable site tracking.
4. Visit
   `https://ghostframe-media.onrender.com/ghostframemedia-admin/setup` once
   to create the admin account (username/password, your choice). The dashboard
   is then at
   `https://ghostframe-media.onrender.com/ghostframemedia-admin`.

The static site stays at `https://www.ghostframe.media`; the admin dashboard
and API stay on the backend's Render address. No `admin.` subdomain is used.

## Render Free sleep and keeping the API awake

Render Free web services spin down after 15 minutes without inbound traffic.
The next request wakes the service, which takes about 50–60 seconds. Render
gives each workspace 750 free instance hours per month; a service kept awake
24/7 uses up to 744 hours, and Render suspends free web services until the next
month if the allowance is used up. Free instances are not intended for
production.

This repo includes `.github/workflows/keep-awake.yml`. It sends a small
`GET https://ghostframe-media.onrender.com/healthz` every 5 minutes, which keeps
one free web service awake and reports failed checks in GitHub Actions. Rules
for this setup:

- Keep only one free web service running in the workspace. Remove old or unused
  free web services, or their hours can exceed 750 and suspend the backend.
- Check **Render Dashboard → Billing → Monthly Included Usage** and confirm the
  hours stay below 750. If you need guaranteed uptime without this limit,
  upgrade the backend to a paid Render instance and delete or disable the
  workflow.
- GitHub can delay scheduled workflows and disables schedules after 60 days
  without repository activity. If the workflow stops, the API sleeps again. For
  a monitor that does not depend on repo activity, use an external uptime checker
  (for example UptimeRobot or Better Stack) on
  `https://ghostframe-media.onrender.com/healthz` every 5 minutes, and remove
  the workflow if you do not want duplicate pings.

Sleep does not lose or double-count analytics:

- The landing beacon keeps failed events in browser `localStorage` for up to
  24 hours and retries them. Every event has a random `eventId`.
- Desktop app telemetry retries failed sends in the background with the same
  `eventId`.
- The database has unique indexes on `event_id`, and routes use
  `INSERT OR IGNORE`, so a retried event is stored once.

## Notes

- The service stores IP addresses and approximate location to show visitor
  counts. This is described on the landing site's `/privacy/` page.
- `GET /healthz` is a fast liveness check that returns `ok` without touching the
  database. It is used by Render health checks and the keep-awake ping.
- `GET /readyz` checks the database connection and returns `ok` or `503`.
- Local files such as `local.db` do not survive a Render spin-down or deploy;
  production data stays in Turso.
