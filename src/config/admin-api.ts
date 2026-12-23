/** Origin of the account and telemetry API (separate Render web service).
 * Defaults to the API's custom domain. Set to an empty string to ship with no
 * tracking beacon at all. For local dev with separate servers, use
 * http://localhost:8787. */
export const adminApiOrigin = (
  import.meta.env.PUBLIC_ADMIN_API_URL ?? "https://www.account.ghostframe.media"
).trim();
