// Best-effort, free geolocation + VPN/proxy heuristic via ip-api.com (no key,
// 45 req/min limit). Never blocks or throws on the caller - a failed or
// rate-limited lookup just means this one event ships without geo/VPN data,
// which is strictly better than dropping the event.

const PRIVATE_IP_RE =
  /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.|0\.0\.0\.0$|::1$|::$|f[cd][0-9a-f]{2}:|fe80:)/i;
const EMPTY_GEO = Object.freeze({ country: null, region: null, city: null, isp: null, isProxy: false });
const GEO_CACHE_TTL_MS = 10 * 60_000;
const GEO_CACHE_MAX = 500;
const geoCache = new Map();

export function normalizeIp(value) {
  let ip = String(value ?? "").trim();
  if (ip.startsWith("::ffff:") && ip.includes(".")) ip = ip.slice(7);
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  return ip;
}

export function getClientIp(req) {
  // Express's trust-proxy-aware req.ip strips spoofed X-Forwarded-For entries
  // behind a single Render proxy. Do not read the leftmost forwarded value.
  const direct = normalizeIp(req.ip || req.socket?.remoteAddress || "");
  if (direct) return direct;
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return normalizeIp(forwarded.split(",").pop());
  }
  return "";
}

function cacheGeo(ip, value, ttlMs) {
  if (geoCache.size >= GEO_CACHE_MAX) {
    const cutoff = Date.now();
    for (const [key, entry] of geoCache) {
      if (entry.expires <= cutoff) geoCache.delete(key);
    }
    if (geoCache.size >= GEO_CACHE_MAX) {
      const oldest = geoCache.keys().next().value;
      if (oldest !== undefined) geoCache.delete(oldest);
    }
  }
  geoCache.set(ip, { value, expires: Date.now() + ttlMs });
}

export async function lookupIp(ip) {
  const cleanIp = normalizeIp(ip);
  if (!cleanIp || PRIVATE_IP_RE.test(cleanIp)) {
    return { ...EMPTY_GEO };
  }
  const cached = geoCache.get(cleanIp);
  if (cached && cached.expires > Date.now()) return { ...cached.value };
  try {
    const url = `http://ip-api.com/json/${encodeURIComponent(cleanIp)}?fields=status,country,regionName,city,isp,proxy,hosting`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!resp.ok) throw new Error(`ip-api status ${resp.status}`);
    const data = await resp.json();
    if (data.status !== "success") {
      const value = { ...EMPTY_GEO };
      cacheGeo(cleanIp, value, 60_000);
      return value;
    }
    const value = {
      country: data.country ?? null,
      region: data.regionName ?? null,
      city: data.city ?? null,
      isp: data.isp ?? null,
      // Best-effort only: ip-api flags known VPN/proxy endpoints (`proxy`) and
      // datacenter/hosting ranges (`hosting`) - real residential VPN exits on
      // consumer ISPs are not caught by either flag.
      isProxy: Boolean(data.proxy || data.hosting),
    };
    cacheGeo(cleanIp, value, GEO_CACHE_TTL_MS);
    return { ...value };
  } catch {
    cacheGeo(cleanIp, { ...EMPTY_GEO }, 30_000);
    return { ...EMPTY_GEO };
  }
}
