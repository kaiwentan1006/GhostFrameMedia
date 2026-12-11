/** Set at build time via Astro `site` (= env SITE_URL on Render). */
export function siteOrigin(): string {
  const s = import.meta.env.SITE;
  return typeof s === "string" ? s.replace(/\/$/, "") : "";
}
