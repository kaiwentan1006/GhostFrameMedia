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

Copy `.env.example` → `.env` locally for the same value.

## Render static site

| Setting | Value |
|---------|--------|
| Root directory | *(repo root)* |
| Build | `npm install && npm run build` |
| Publish | `dist` |
| `NODE_VERSION` | `20` |

## Windows installer + auto-update

The installer (~300 MB) is **too large for GitHub** (100 MB file limit), so it is git-ignored and must be hosted outside this repo.

1. On a build machine: `scripts\build_desktop_exe.bat` (Inno Setup 6 for the installer).
2. Upload `GhostFrame-Setup.exe` to a public host — e.g. a GitHub Release on a **public** repo, Cloudflare R2, or S3.
3. In `public/releases/manifest.json`, set `version`, `released`, `sha256`, and `installer_url` / `download_url` to the hosted file's URL (set `installer_path` to the same URL).
4. In Render, set **`PUBLIC_APP_DOWNLOAD_URL`** to that URL, commit the manifest, and deploy.
5. The download page reads the manifest at build time and refreshes version/checksum/link client-side; the desktop app checks the same manifest on launch.

## Content SEO

- **Page metadata lives in one place:** `src/data/pages.mjs` (title, H1, description, `updated` date, OG slug, sitemap priority). The sitemap `lastmod`, page `<head>`, JSON-LD and OG images all read from it. Bump `updated` when you materially change a page.
- **OG images and icons are PNGs** (social platforms don't render SVG). After adding a page or changing an `ogTitle`, run `npm run assets` and commit `public/og/*.png`.
- **Build-time checks** (`scripts/verify-seo-build.mjs`, runs when `SITE_URL` is set): every registered page is built, in the sitemap, has a matching canonical, exactly one `<h1>`, a title ≤ 70 chars, a 70–165 char description, JSON-LD, an OG image, and no duplicate titles or descriptions. 404 is `noindex`.
- After deploy, use **one** GSC property matching `SITE_URL`, resubmit `{SITE_URL}/sitemap-index.xml`, and request indexing for `/`, `/download/` and the guides.
