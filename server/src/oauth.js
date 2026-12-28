/**
 * OAuth 2.0 sign-in with Google.
 *
 * The redirect URI is ${PUBLIC_API_URL}/api/auth/callback/google.
 * The client id and secret come from the environment.
 */

import crypto from "node:crypto";
import { apiBaseUrl } from "./config.js";

export const PROVIDERS = Object.freeze(["google"]);
const PROVIDER_LABEL = { google: "Google" };

export class OAuthError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function normalizeProvider(raw) {
  const value = String(raw ?? "").trim().toLowerCase();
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
    signal: AbortSignal.timeout(15_000),
  });
  const token = await readJson(tokenRes, "google");
  const infoRes = await fetchImpl("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
    signal: AbortSignal.timeout(15_000),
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

const SIGN_IN = {
  google: {
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scope: "openid email profile",
    pkce: true,
    profile: googleProfile,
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
