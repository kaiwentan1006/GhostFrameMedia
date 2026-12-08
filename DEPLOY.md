# Deploy ghostframe.media on Render

Repository: **[GhostFrameMedia](https://github.com/kaiwentan1006/GhostFrameMedia)** (site files at **repo root**, not `landing/`).

| Host | URL |
|------|-----|
| **Canonical (SEO)** | **https://www.ghostframe.media** |
| Apex | https://ghostframe.media → redirect to **www** in Render (recommended) |
| Render default | https://ghostframe.onrender.com |

Set **`SITE_URL=https://www.ghostframe.media`** on Render (or delete `SITE_URL` — the build **forces www** even if apex is set). After every deploy, open `sitemap-index.xml` and confirm `<loc>https://www.ghostframe.media/...` not apex.

## 1. Render static site

| Field | Value |
|-------|--------|
| **Root Directory** | *(leave empty — repo root)* |
| **Build Command** | `npm install && npm run build` |
| **Publish Directory** | `dist` |

**Environment:**

| Key | Value |
|-----|--------|
| `SITE_URL` | `https://www.ghostframe.media` |
| `NODE_VERSION` | `20` |
| `PUBLIC_APP_DOWNLOAD_URL` | *(optional)* full URL to `.zip` if not using `public/downloads/` |

**Redeploy** after changing `SITE_URL`.

## 2. Custom domains

1. Add **`www.ghostframe.media`** and **`ghostframe.media`** in Render.
2. DNS per Render’s panel.
3. Redirect **apex → www** (or www → apex — but pick **one** canonical; this project uses **www**).
4. Redirect **ghostframe.onrender.com** → **https://www.ghostframe.media**.

## 3. Sitemap & Google Search Console

### What went wrong (common)

- GSC property is **`https://www.ghostframe.media`** but `SITE_URL` was **`https://ghostframe.media`** → sitemap listed apex URLs; robots pointed at apex sitemap. Fix: **`SITE_URL=https://www.ghostframe.media`** and redeploy.
- Submitting only **`/sitemap-index.xml`** without the full URL can fail on some setups. Use the **full URL** below.

### After redeploy, verify

1. https://www.ghostframe.media/robots.txt  
   `Sitemap: https://www.ghostframe.media/sitemap-index.xml`
2. https://www.ghostframe.media/sitemap-index.xml  
   `<loc>https://www.ghostframe.media/sitemap-0.xml</loc>`
3. https://www.ghostframe.media/sitemap-0.xml  
   contains `https://www.ghostframe.media/`

### Search Console

1. Add **URL prefix** property: `https://www.ghostframe.media`
2. **Sitemaps** → submit exactly:  
   `https://www.ghostframe.media/sitemap-index.xml`  
   (not a relative path alone).
3. If status was **Couldn’t fetch**, click the row → view details, then **Validate fix** after redeploy.

## 4. Windows app download

1. Build or copy your desktop zip (e.g. `GhostFrame-portable-app.zip`).
2. Place it at **`public/downloads/GhostFrame-portable-app.zip`** in this repo (or set `PUBLIC_APP_DOWNLOAD_URL` to a GitHub Release asset).
3. Commit & push → landing **Download for Windows** button serves `/downloads/GhostFrame-portable-app.zip`.

## Local dev

```powershell
$env:SITE_URL="https://www.ghostframe.media"
npm install
npm run dev
```