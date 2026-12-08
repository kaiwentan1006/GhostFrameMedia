/** Hard-coded canonical; Astro `site` is set in astro.config.mjs to the same host. */
export const canonicalSite = "https://www.ghostframe.media";

export const appDownloadUrl =
  import.meta.env.PUBLIC_APP_DOWNLOAD_URL?.trim() ||
  "/downloads/GhostFrame-portable-app.zip";