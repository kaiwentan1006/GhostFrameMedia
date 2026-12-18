# Deploy on Render

## Why `www` and apex are not “the same”

Browsers often redirect between `https://ghostframe.media` and `https://www.ghostframe.media`, so humans see one site. **Google Search Console treats each URL prefix as a separate property.** Sitemaps, canonical tags, and `SITE_URL` must use **one** chosen origin everywhere, or Search Console reports errors even when the site “looks fine” in a browser.

**“Couldn’t fetch” on `/sitemap-index.xml`** almost always means Google’s crawler cannot reach that URL on the property you submitted — for example the apex domain is not attached to this Render static site, DNS points elsewhere, or SSL is not ready. Fixing that is **hosting/DNS**, not changing sitemap XML on the `onrender.com` URL.

Checklist:

1. Render → your static site → **Custom Domains**: add the host you want as canonical (`ghostframe.media` **or** `www.ghostframe.media`).
2. Set **`SITE_URL`** to that exact origin (no trailing slash).
3. Redirect the other host to the canonical one in Render.
4. In a browser on the **custom domain** (not only `*.onrender.com`), open `{SITE_URL}/sitemap-index.xml` — it must load.
5. In GSC, use the **matching** URL-prefix property and submit **`{SITE_URL}/sitemap-index.xml`** (full URL).

The `onrender.com` preview URL will still build sitemaps with `SITE_URL` inside `<loc>` — that is correct so production URLs are indexed, not the Render hostname.

## SITE_URL (required for correct SEO)

| Your canonical site | Set SITE_URL to |
|---------------------|-----------------|
| `https://www.ghostframe.media` | `https://www.ghostframe.media` |
| `https://ghostframe.media` | `https://ghostframe.media` |

After changing `SITE_URL`, trigger **Manual Deploy**. Build runs `verify-seo-build.mjs`: sitemap and `robots.txt` must contain that exact origin.

On Render (or any build with `CI` set) the build **fails** if `SITE_URL` is missing, instead of silently shipping `localhost` canonicals. Make sure PR preview environments inherit it.

Copy `.env.example` → `.env` locally for the same value.

## Render static site

| Setting | Value |
|---------|--------|
| Root directory | *(repo root)* |
| Build | `npm install && npm run build` |
| Publish | `dist` |
| `NODE_VERSION` | `20` |

## Visitor analytics + admin dashboard

The landing repo also ships `server/` (`ghostframe-admin-api`), a small Express service that stores site visits, download starts and anonymous desktop app events in Turso, and serves the admin dashboard at `/ghostframemedia-admin`.

- **Render web service:** `render.yaml` declares the backend web service `ghostframe-media` (`rootDir: server`, health check `/healthz`). Its address is the Render HTTPS URL `https://ghostframe-media.onrender.com`. No custom domain or DNS record is needed.
- **Env vars on Render:** `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `ALLOWED_ORIGIN=https://www.ghostframe.media`.
- **Landing static site:** `PUBLIC_ADMIN_API_URL=https://ghostframe-media.onrender.com` (already the code default and set in `render.yaml`). Set it to an empty string to ship without site tracking.
- **First admin account:** open `https://ghostframe-media.onrender.com/ghostframemedia-admin/setup` once.
- Details: `server/README.md`. Privacy wording: `src/pages/privacy/index.astro`.

### Render Free sleep and keep-awake

Render Free web services spin down after 15 minutes without inbound traffic and take about 50–60 seconds to wake. The backend repo runs `.github/workflows/keep-awake.yml`, which calls `/healthz` every 5 minutes. Keep only one free web service in the workspace: one service awake 24/7 uses up to 744 of the 750 monthly free instance hours. For guaranteed always-on service, upgrade the backend to a paid Render instance. Landing beacons and desktop events retry with a stable event ID, so a cold start does not lose or double-count events. See `server/README.md` for details.

## Windows installer + auto-update

The installer (~790 MB as of v0.6.1) is **too large for a git repo** (GitHub's 100 MB file limit), so it is git-ignored and must be hosted outside this repo. GitHub Release assets (up to 2 GB each) are fine.

### Releasing a new version (no website edits needed)

1. On a build machine: `scripts\build_desktop_exe.bat` (Inno Setup 6 for the installer).
2. Publish a GitHub Release tagged `v<version>` in `kaiwentan1006/GhostFrameMedia` with `GhostFrame-Setup.exe` attached.
3. That's it. `.github/workflows/redeploy-on-release.yml` triggers a Render deploy, and the build reads the latest release from the GitHub API: version, date, size and SHA-256 (GitHub computes the digest on upload).

### How it fits together

| Piece | Source |
|-------|--------|
| Download buttons | Always `/download/windows/`, a same-site URL. Hovering never shows the installer's real location. |
| `/download/windows/` | `noindex` hand-off page that starts the download from `releases/latest/download/GhostFrame-Setup.exe`, so it serves the newest installer even before the site rebuilds. `PUBLIC_APP_DOWNLOAD_URL` overrides the target. |
| Version, date, size, checksum | Latest GitHub Release, read at build time (`src/config/release.ts`). |
| `/releases/manifest.json` | Generated at build time from the same data (`src/pages/releases/manifest.json.ts`). The desktop app reads it, and also checks the GitHub Release directly. |
| `src/data/release-fallback.json` | Used only if GitHub can't be reached during a build (the build log says `[release] … from fallback`). `scripts/publish_desktop_release.py` keeps it current. |

### One-time setup

1. Render → static site → **Settings → Deploy Hook**: copy the URL.
2. GitHub → this repo → **Settings → Secrets and variables → Actions**: add `RENDER_DEPLOY_HOOK_URL` with that URL.
3. Optional: add a `GITHUB_TOKEN` env var on Render (a fine-grained token with no extra permissions) so the build's API call isn't rate-limited on shared build IPs.

`npm run build` must not reference the installer directly: `verify-seo-build.mjs` fails if any page contains a `releases/download` URL.

## Content SEO

- **Page metadata lives in one place:** `src/data/pages.mjs` (title, H1, description, `updated` date, OG slug, sitemap priority). The sitemap `lastmod`, page `<head>`, JSON-LD and OG images all read from it. Bump `updated` when you materially change a page.
- **OG images and icons are PNGs** (social platforms don't render SVG). After adding a page or changing an `ogTitle`, run `npm run assets` and commit `public/og/*.png`.
- **Build-time checks** (`scripts/verify-seo-build.mjs`; required on Render/CI, skipped locally without `SITE_URL`): every registered page is built, in the sitemap, has a matching canonical, exactly one `<h1>`, a title ≤ 70 chars, a 70–165 char description, JSON-LD, an OG image, and no duplicate titles or descriptions. 404 is `noindex`.
- After deploy, use **one** GSC property matching `SITE_URL`, resubmit `{SITE_URL}/sitemap-index.xml`, and request indexing for `/`, `/download/` and the guides.
