/** Deployment URLs read from the environment at call time. */

const strip = (value) => String(value ?? "").trim().replace(/\/$/, "");

/** Public origin of the static landing site (where the account page lives). */
export function siteUrl() {
  const configured = strip(process.env.SITE_URL) || "https://www.ghostframe.media";
  try {
    const url = new URL(configured);
    if (url.hostname.toLowerCase() === "ghostframe.media") {
      url.hostname = "www.ghostframe.media";
    }
    return strip(url.href);
  } catch {
    return configured;
  }
}

/** Public origin of this API (used to build OAuth redirect URIs). */
export function apiBaseUrl() {
  return strip(process.env.PUBLIC_API_URL) || "https://ghostframe-media.onrender.com";
}

export function isProduction() {
  return process.env.NODE_ENV === "production";
}
