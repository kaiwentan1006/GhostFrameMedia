/**
 * OAuth 2.0 sign-in with Google, X (Twitter) and Facebook.
 *
 * Only three providers are supported. Redirect URIs are
 *   ${PUBLIC_API_URL}/api/auth/callback/{google|x|facebook}
 * and each provider's client id/secret comes from the environment.
 */

import crypto from "node:crypto";
import { apiBaseUrl } from "./config.js";

export const PROVIDERS = Object.freeze(["google", "x", "facebook"]);
const PROVIDER_LABEL = { google: "Google", x: "X", facebook: "Facebook" };

export class OAuthError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function normalizeProvider(raw) {
  const value = String(raw ?? "").trim().toLowerCase();
  if (value === "twitter" || value === "twitter/x") return "x";
  return PROVIDERS.includes(value) ? value : null;
}

function credentials(provider) {
  const prefix = provider.toUpperCase();
  return {
    clientId: process.env[`${prefix}_CLIENT_ID`] || "",
    clientSecret: process.env[`${prefix}_CLIENT_SECRET`] || "",
  };
}

export function callbackUrl(provider) {
  return `${apiBaseUrl()}/api/auth/callback/${provider}`;
}

export function pkcePair() {
  const verifier = crypto.randomBytes(48).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function providerStatus() {
  return PROVIDERS.map((id) => {
    const { clientId, clientSecret } = credentials(id);
    return { id, label: PROVIDER_LABEL[id], configured: Boolean(clientId && clientSecret) };
  });
}

function cookieHeader(json) {
  const preimage = JSON.stringify(json);
  return `ghostframe_oauth=${Buffer.from(preimage, "utf8").toString("base64url")}`;
}

async function readJson(res, provider) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message = data?.error_description || data?.error?.message || data?.error || `HTTP ${res.status}`;
    throw new OAuthError("provider_error", `${PROVIDER_LABEL[provider]} sign-in failed: ${message}`);
  }
  return data ?? {};
}

async function googleProfile(code, redirectUri, codeVerifier, fetchImpl) {
  const { clientId, clientSecret } = credentials("google");
  const tokenRes = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    }),
  });
  const token = await readJson(tokenRes, "google");
  const infoRes = await fetchImpl("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  const info = await readJson(infoRes, "google");
  if (!info.sub) throw new OAuthError("provider_error", "Google did not return an account id.");
  return {
    providerUserId: String(info.sub),
    email: info.email_verified === false ? null : info.email || null,
    emailVerified: info.email_verified === true,
    name: info.name || info.given_name || null,
    avatarUrl: info.picture || null,
  };
}

async function xProfile(code, redirectUri, codeVerifier, fetchImpl) {
  const { clientId, clientSecret } = credentials("x");
  const basic = Buffer.from(
    `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`
  ).toString("base64");
  const tokenRes = await fetchImpl("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basic}`,
    },
    body: new URLSearchParams({
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
      client_id: clientId,
    }),
  });
  const token = await readJson(tokenRes, "x");
  const meRes = await fetchImpl(
    "https://api.x.com/2/users/me?user.fields=profile_image_url,email",
    { headers: { Authorization: `Bearer ${token.access_token}` } }
  );
  const me = await readJson(meRes, "x");
  const u = me.data || {};
  if (!u.id) throw new OAuthError("provider_error", "X did not return an account id.");
  return {
    providerUserId: String(u.id),
    // X's users.email scope returns an email when available; it is optional.
    email: u.email || null,
    emailVerified: false,
    name: u.name || u.username || null,
    avatarUrl: u.profile_image_url || null,
  };
}

async function facebookProfile(code, redirectUri, _codeVerifier, fetchImpl) {
  const { clientId, clientSecret } = credentials("facebook");
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    client_secret: clientSecret,
    code,
  });
  const tokenRes = await fetchImpl(`https://graph.facebook.com/v21.0/oauth/access_token?${query}`);
  const token = await readJson(tokenRes, "facebook");
  const userQuery = new URLSearchParams({
    fields: "id,name,email,picture.type(large)",
    access_token: token.access_token,
  });
  const meRes = await fetchImpl(`https://graph.facebook.com/v21.0/me?${userQuery}`);
  const me = await readJson(meRes, "facebook");
  if (!me.id) throw new OAuthError("provider_error", "Facebook did not return an account id.");
  if (!me.email) {
    throw new OAuthError("email_unavailable", "Facebook did not return an email address. Check the email permission or use another sign-in provider.");
  }
  return {
    providerUserId: String(me.id),
    email: me.email,
    // Facebook Login's email field does not expose a separate verified flag.
    // Do not treat its presence alone as proof of verification.
    emailVerified: false,
    name: me.name || null,
    avatarUrl: me.picture?.data?.url || null,
  };
}

const SIGN_IN = {
  google: {
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scope: "openid email profile",
    pkce: true,
    profile: googleProfile,
  },
  x: {
    authorizeUrl: "https://x.com/i/oauth2/authorize",
    scope: "users.read users.email",
    pkce: true,
    profile: xProfile,
  },
  facebook: {
    authorizeUrl: "https://www.facebook.com/v21.0/dialog/oauth",
    scope: "email,public_profile",
    pkce: false,
    profile: facebookProfile,
  },
};

/**
 * Build the provider authorization URL. Returns ``null`` when the provider is
 * not configured on this deployment.
 */
export function buildAuthorizeUrl(provider, state, codeChallenge) {
  const spec = SIGN_IN[provider];
  const { clientId, clientSecret } = credentials(provider);
  if (!spec || !clientId || !clientSecret) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl(provider),
    response_type: "code",
    scope: spec.scope,
    state,
  });
  if (spec.pkce && codeChallenge) {
    params.set("code_challenge", codeChallenge);
    params.set("code_challenge_method", "S256");
  }
  return `${spec.authorizeUrl}?${params.toString()}`;
}

/**
 * Exchange an authorization code for a normalized profile:
 * ``{ providerUserId, email, emailVerified, name, avatarUrl }``.
 */
export async function exchangeCodeForProfile(provider, { code, codeVerifier, fetchImpl = fetch }) {
  const spec = SIGN_IN[provider];
  if (!spec) throw new OAuthError("unknown_provider", "Unknown sign-in provider.");
  const { clientId, clientSecret } = credentials(provider);
  if (!clientId || !clientSecret) {
    throw new OAuthError("provider_not_configured", `${PROVIDER_LABEL[provider]} sign-in is not configured.`);
  }
  return spec.profile(code, callbackUrl(provider), codeVerifier || "", fetchImpl);
}

/** Default OAuth adapter passed to the app factory. */
export const defaultOAuth = {
  providers: providerStatus,
  isConfigured: (provider) => {
    const { clientId, clientSecret } = credentials(provider);
    return Boolean(SIGN_IN[provider] && clientId && clientSecret);
  },
  normalizeProvider,
  pkcePair,
  buildAuthorizeUrl,
  exchangeCodeForProfile,
  cookieHeader,
};

export { PROVIDER_LABEL };
