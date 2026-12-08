# Deploy ghostframe.media on Render

| Host | URL |
|------|-----|
| **Canonical (SEO)** | https://ghostframe.media |
| **Render default** | https://ghostframe.onrender.com |

All canonical tags, Open Graph URLs, `sitemap-index.xml`, and `robots.txt` use **`SITE_URL=https://ghostframe.media`** at build time.

## 1. Create static site

1. [Render Dashboard](https://dashboard.render.com) → **New** → **Static Site**.
2. Connect your Git repository.
3. Settings:

| Field | Value |
|-------|--------|
| Name | `ghostframe-landing` |
| **Root Directory** | `landing` |
| **Build Command** | `npm install && npm run build` |
| **Publish Directory** | `dist` |

4. **Environment** → add:

| Key | Value |
|-----|--------|
| `SITE_URL` | `https://ghostframe.media` |
| `NODE_VERSION` | `20` |

5. **Create Static Site** → wait for first deploy on `ghostframe.onrender.com`.

## 2. Custom domain (ghostframe.media)

1. Static site → **Settings** → **Custom Domains** → add `ghostframe.media` and `www.ghostframe.media` if you use www.
2. At your DNS provider (registrar):

   - **Apex** `ghostframe.media`: use Render’s **A/ALIAS** records shown in the dashboard, **or**
   - **CNAME** `www` → `ghostframe.onrender.com` (if using www only).

3. Enable **HTTPS** (Let’s Encrypt) in Render when DNS is verified.
4. **Redeploy** after DNS is live (no code change required if `SITE_URL` is already `https://ghostframe.media`).

### Optional: redirect Render URL to apex

In Render custom domains, set **ghostframe.onrender.com** to redirect to **https://ghostframe.media** so search engines consolidate on one host.

## 3. SEO after go-live

1. Open `https://ghostframe.media/sitemap-index.xml` — should list `https://ghostframe.media/`.
2. Google Search Console → add property **ghostframe.media** → submit sitemap.
3. Verify page source contains `<link rel="canonical" href="https://ghostframe.media/" />`.

## 4. Blueprint (optional)

Repo includes `landing/render.yaml` for **New → Blueprint** with the same settings.

## Local dev

```bash
cd landing
npm install
# PowerShell:
$env:SITE_URL="https://ghostframe.media"
npm run dev
```

> **Note:** If `npm install` fails on Windows under paths with parentheses, build on Render or clone to a short path like `E:\ghostframe\landing`.