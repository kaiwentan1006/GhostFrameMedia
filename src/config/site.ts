/** Set at build time via Astro `site` (= env SITE_URL on Render). */
export function siteOrigin(): string {
  const s = import.meta.env.SITE;
  return typeof s === "string" ? s.replace(/\/$/, "") : "";
}

/** Prefer release.ts `installerDownloadHref()` for the Windows installer. */
export const appDownloadUrl =
  import.meta.env.PUBLIC_APP_DOWNLOAD_URL?.trim() ||
  "/downloads/GhostFrame-Setup.exe";