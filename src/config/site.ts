/** Canonical origin — must match Google Search Console URL-prefix property and Render SITE_URL. */
export const canonicalSite =
  (import.meta.env.SITE ?? "https://www.ghostframe.media").replace(/\/$/, "");

/** Windows desktop / portable bundle (upload to public/downloads/ or set PUBLIC_APP_DOWNLOAD_URL on Render). */
export const appDownloadUrl =
  import.meta.env.PUBLIC_APP_DOWNLOAD_URL?.trim() ||
  "/downloads/GhostFrame-portable-app.zip";