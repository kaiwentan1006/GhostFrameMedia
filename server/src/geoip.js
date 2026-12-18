// Best-effort, free geolocation + VPN/proxy heuristic via ip-api.com (no key,
// 45 req/min limit). Never blocks or throws on the caller - a failed or
// rate-limited lookup just means this one event ships without geo/VPN data,
// which is strictly better than dropping the event.

const PRIVATE_IP_RE =
  /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|::1$|fc00:|fe80:)/;

export function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress ?? req.ip ?? "";
}

export async function lookupIp(ip) {
  if (!ip || PRIVATE_IP_RE.test(ip)) {
    return { country: null, region: null, city: null, isp: null, isProxy: false };
  }
  try {
    const url = `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,regionName,city,isp,proxy,hosting`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!resp.ok) throw new Error(`ip-api status ${resp.status}`);
    const data = await resp.json();
    if (data.status !== "success") {
      return { country: null, region: null, city: null, isp: null, isProxy: false };
    }
    return {
      country: data.country ?? null,
      region: data.regionName ?? null,
      city: data.city ?? null,
      isp: data.isp ?? null,
      // Best-effort only: ip-api flags known VPN/proxy endpoints (`proxy`) and
      // datacenter/hosting ranges (`hosting`) - real residential VPN exits on
      // consumer ISPs are not caught by either flag.
      isProxy: Boolean(data.proxy || data.hosting),
    };
  } catch {
    return { country: null, region: null, city: null, isp: null, isProxy: false };
  }
}
