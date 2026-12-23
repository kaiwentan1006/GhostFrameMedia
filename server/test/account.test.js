/**
 * Account API tests: OAuth flows, device binding, quotas, referrals, teams,
 * and crypto top-up account access. Runs against throwaway SQLite with fake OAuth.
 *
 * Run: npm test
 */

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "gf-account-test-"));
process.env.TURSO_DATABASE_URL = `file:${join(dir, "test.db")}`;
process.env.TURSO_AUTH_TOKEN = "";
process.env.SITE_URL = "https://site.test";
process.env.PUBLIC_API_URL = "https://api.test";
process.env.ALLOWED_ORIGIN = "https://site.test";
process.env.NODE_ENV = "test";

const { initSchema } = await import("../src/db.js");
const accounts = await import("../src/accounts.js");
const { createApp } = await import("../src/app.js");
const { defaultOAuth } = await import("../src/oauth.js");
const { apiBaseUrl, siteUrl } = await import("../src/config.js");
const { PLANS, normalizeMode, minimumPlanForMode } = await import("../src/plans.js");

await initSchema();

// ----------------------------------------------------------------- fixtures

const fakeOAuth = {
  providers: () => [{ id: "google", label: "Google", configured: true }],
  isConfigured: () => true,
  normalizeProvider: defaultOAuth.normalizeProvider,
  pkcePair: () => ({ verifier: "verifier", challenge: "challenge" }),
  buildAuthorizeUrl: (provider, state) => `https://provider.test/${provider}/auth?state=${state}`,
  exchangeCodeForProfile: async (provider, { code }) => {
    const [, sub, email] = String(code).split(":");
    if (!sub) throw new Error("bad test code");
    return {
      providerUserId: `${provider}:${sub}`,
      email: email || null,
      emailVerified: true,
      name: `User ${sub}`,
      avatarUrl: null,
    };
  },
  cookieHeader: defaultOAuth.cookieHeader,
};

const app = createApp({ oauth: fakeOAuth, enableAdmin: false });
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

function locationOf(res) {
  const loc = res.headers.get("location");
  assert.ok(loc, `expected a redirect, got ${res.status}`);
  return new URL(loc, base);
}

async function startOAuth({ provider = "google", flow, device, ref } = {}) {
  const params = new URLSearchParams({ provider });
  if (flow) params.set("flow", flow);
  if (device) params.set("device", device);
  if (ref) params.set("ref", ref);
  const res = await fetch(`${base}/api/auth/start?${params}`, { redirect: "manual" });
  assert.equal(res.status, 302);
  const authorize = new URL(res.headers.get("location"));
  return authorize.searchParams.get("state");
}

async function callback({ provider = "google", state, code }) {
  const params = new URLSearchParams({ state, code });
  const res = await fetch(`${base}/api/auth/callback/${provider}?${params}`, { redirect: "manual" });
  assert.equal(res.status, 302);
  return locationOf(res);
}

async function login({ provider = "google", sub, email, ref } = {}) {
  const state = await startOAuth({ provider, ref });
  const dest = await callback({ provider, state, code: `${provider}:${sub}:${email}` });
  const loginCode = dest.searchParams.get("login");
  assert.ok(loginCode, `no login code in ${dest}`);
  const res = await fetch(`${base}/api/auth/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: loginCode }),
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function api(path, token, { method = "GET", body } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const deviceHash = "a".repeat(64);
const deviceComponents = ["1".repeat(32), "2".repeat(32), "3".repeat(32)];

// -------------------------------------------------------------------- tests

test("plan catalog matches the product tiers", () => {
  assert.equal(PLANS.free.monthlyLimit, 30);
  assert.equal(PLANS.free.dailyLimit, null);
  assert.deepEqual([...PLANS.free.modes], ["cpu_fast", "cpu_normal", "cpu_slow", "gpu_fast"]);
  assert.equal(PLANS.free.regenerate, false);
  assert.equal(PLANS.premium.priceMonthly, 14.99);
  assert.equal(PLANS.premium.dailyLimit, 5);
  assert.equal(PLANS.premium.monthlyLimit, 150);
  assert.ok(PLANS.premium.modes.includes("gpu_normal"));
  assert.equal(PLANS.premium.regenerate, true);
  assert.equal(PLANS.max.priceMonthly, 99.99);
  assert.equal(PLANS.max.monthlyLimit, null);
  assert.equal(PLANS.max.teamSeats, 5);
  assert.ok(PLANS.max.modes.includes("gpu_slow"));
  assert.equal(normalizeMode("best"), "cpu_slow");
  assert.equal(normalizeMode("gpu_best"), "gpu_slow");
  assert.equal(minimumPlanForMode("gpu_normal"), "premium");
  assert.equal(minimumPlanForMode("gpu_slow"), "max");
});

test("apex landing configuration is normalized to the canonical www origin", () => {
  const previousSiteUrl = process.env.SITE_URL;
  process.env.SITE_URL = "https://ghostframe.media";
  try {
    assert.equal(siteUrl(), "https://www.ghostframe.media");
  } finally {
    process.env.SITE_URL = previousSiteUrl;
  }
});

test("API default uses the custom account domain", () => {
  const previousApiUrl = process.env.PUBLIC_API_URL;
  delete process.env.PUBLIC_API_URL;
  try {
    assert.equal(apiBaseUrl(), "https://www.account.ghostframe.media");
  } finally {
    if (previousApiUrl === undefined) delete process.env.PUBLIC_API_URL;
    else process.env.PUBLIC_API_URL = previousApiUrl;
  }
});

test("web sign-in creates one account and reuses the verified Google identity", async () => {
  const alice = await login({ sub: "alice-sub", email: "alice@example.com" });
  assert.ok(alice.token);
  assert.equal(alice.profile.plan.id, "free");
  assert.equal(alice.profile.user.email, "alice@example.com");
  assert.equal(alice.profile.entitlements.monthlyLimit, 30);
  assert.match(alice.profile.referral.code, /^[A-Z2-9]{8}$/);
  assert.match(alice.profile.referral.url, /^https:\/\/site\.test\/account\/\?ref=/);

  // Same provider account again -> same user.
  const again = await login({ sub: "alice-sub", email: "alice@example.com" });
  assert.equal(again.profile.user.id, alice.profile.user.id);
  assert.deepEqual(defaultOAuth.providers().map((provider) => provider.id), ["google"]);
  assert.equal(defaultOAuth.normalizeProvider("x"), null);
  assert.equal(defaultOAuth.normalizeProvider("facebook"), null);
});

test("profile requires a valid bearer token", async () => {
  const res = await api("/api/account/profile", "not-a-token");
  assert.equal(res.status, 401);
  assert.equal(res.data.error, "unauthorized");
});

test("device sign-in binds one device to one account and rejects a second account", async () => {
  const bob = await login({ sub: "bob-sub", email: "bob@example.com" });

  const start = await api("/api/account/device/start", null, {
    method: "POST",
    body: { deviceId: deviceHash, components: deviceComponents, appVersion: "0.6.0" },
  });
  assert.equal(start.status, 200);
  assert.match(start.data.code, /^[A-Z2-9]{8}$/);
  assert.equal(start.data.loginUrl, `https://site.test/account/?device=${start.data.code}`);

  // Browser signs in as Bob to approve the device.
  const state = await startOAuth({ flow: "device", device: start.data.code });
  const dest = await callback({ provider: "google", state, code: "google:bob-sub:bob@example.com" });
  assert.equal(dest.origin + dest.pathname, "https://site.test/account/");
  assert.equal(dest.searchParams.get("device"), "done");

  // Wrong device cannot poll.
  const wrong = await api("/api/account/device/poll", null, {
    method: "POST",
    body: { code: start.data.code, deviceId: "b".repeat(64) },
  });
  assert.equal(wrong.status, 403);

  const poll = await api("/api/account/device/poll", null, {
    method: "POST",
    body: { code: start.data.code, deviceId: deviceHash },
  });
  assert.equal(poll.status, 200);
  assert.equal(poll.data.status, "approved");
  assert.ok(poll.data.token);
  assert.equal(poll.data.profile.user.id, bob.profile.user.id);

  // Polling again does not mint a second token.
  const secondPoll = await api("/api/account/device/poll", null, {
    method: "POST",
    body: { code: start.data.code, deviceId: deviceHash },
  });
  assert.equal(secondPoll.data.status, "consumed");

  // Desktop token works on the profile endpoint.
  const profile = await api("/api/account/profile", poll.data.token);
  assert.equal(profile.status, 200);
  assert.equal(profile.data.profile.user.id, bob.profile.user.id);

  // A different account (Carol) cannot take over the same device.
  await login({ sub: "carol-sub", email: "carol@example.com" });
  const second = await api("/api/account/device/start", null, {
    method: "POST",
    body: { deviceId: deviceHash, components: deviceComponents },
  });
  const state2 = await startOAuth({ flow: "device", device: second.data.code });
  const blocked = await callback({ provider: "google", state: state2, code: "google:carol-sub:carol@example.com" });
  assert.equal(blocked.pathname, "/account/");
  assert.equal(blocked.searchParams.get("error"), "device_bound");
  assert.equal(blocked.searchParams.get("device"), second.data.code);
  const stillPending = await api("/api/account/device/poll", null, {
    method: "POST",
    body: { code: second.data.code, deviceId: deviceHash },
  });
  assert.equal(stillPending.data.status, "pending");
});

test("an existing web session can approve a desktop request without another Google login", async () => {
  const account = await login({ sub: "session-approve", email: "session-approve@example.com" });
  const identity = "c".repeat(64);
  const start = await api("/api/account/device/start", null, {
    method: "POST",
    body: { deviceId: identity, components: deviceComponents, appVersion: "0.6.2" },
  });
  assert.equal(start.status, 200);

  const unauthorized = await api("/api/account/device/approve", null, {
    method: "POST",
    body: { code: start.data.code },
  });
  assert.equal(unauthorized.status, 401);

  const approved = await api("/api/account/device/approve", account.token, {
    method: "POST",
    body: { code: start.data.code },
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.data.approved, true);

  const poll = await api("/api/account/device/poll", null, {
    method: "POST",
    body: { code: start.data.code, deviceId: identity },
  });
  assert.equal(poll.status, 200);
  assert.equal(poll.data.status, "approved");
  assert.equal(poll.data.profile.user.id, account.profile.user.id);
});

test("sign out everywhere revokes every web session for the account", async () => {
  const first = await login({ sub: "revoke-sessions", email: "revoke@example.com" });
  const second = await login({ sub: "revoke-sessions", email: "revoke@example.com" });
  const revoked = await api("/api/auth/logout-all", first.token, { method: "POST", body: {} });
  assert.equal(revoked.status, 200);
  assert.equal((await api("/api/account/profile", first.token)).status, 401);
  assert.equal((await api("/api/account/profile", second.token)).status, 401);
});

test("device start validates the combined identity and component hashes", async () => {
  const res = await api("/api/account/device/start", null, {
    method: "POST",
    body: { deviceId: "not-a-hash", components: ["abc"] },
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.error, "invalid_device");
});

test("free quota is 30 a month, mode access is enforced, regeneration is Premium+", async () => {
  // Bob still has the device-bound session from the earlier test, but get a fresh web login.
  const { token } = await login({ sub: "bob-sub", email: "bob@example.com" });
  const deniedMode = await api("/api/account/consume", token, {
    method: "POST",
    body: { mode: "gpu_normal" },
  });
  assert.equal(deniedMode.status, 403);
  assert.equal(deniedMode.data.error, "mode_not_allowed");
  assert.equal(deniedMode.data.requiredPlan, "premium");

  const deniedRegen = await api("/api/account/consume", token, {
    method: "POST",
    body: { mode: "cpu_fast", regenerate: true },
  });
  assert.equal(deniedRegen.status, 403);
  assert.equal(deniedRegen.data.error, "feature_not_allowed");

  for (let i = 0; i < 30; i++) {
    const ok = await api("/api/account/consume", token, { method: "POST", body: { mode: "cpu_fast" } });
    assert.equal(ok.status, 200, `generation ${i + 1} failed: ${JSON.stringify(ok.data)}`);
    assert.equal(ok.data.usage.month.used, i + 1);
  }
  const over = await api("/api/account/consume", token, { method: "POST", body: { mode: "cpu_fast" } });
  assert.equal(over.status, 429);
  assert.equal(over.data.error, "quota_exhausted");
  assert.equal(over.data.limit, "monthly");
  assert.equal(over.data.usage.month.used, 30);
});

test("Premium has 5 a day, 150 a month, and GPU Normal + regeneration", async () => {
  const erin = await login({ sub: "erin-sub", email: "erin@example.com" });
  await accounts.updatePlan(erin.profile.user.id, "premium", { status: "active" });
  const { token, profile } = await login({ sub: "erin-sub", email: "erin@example.com" });
  assert.equal(profile.plan.id, "premium");
  assert.equal(profile.usage.day.limit, 5);
  assert.equal(profile.usage.month.limit, 150);

  const regen = await api("/api/account/consume", token, {
    method: "POST",
    body: { mode: "gpu_normal", regenerate: true },
  });
  assert.equal(regen.status, 200);
  assert.equal(regen.data.usage.day.used, 1);
  for (let i = 1; i < 5; i++) {
    const ok = await api("/api/account/consume", token, { method: "POST", body: { mode: "gpu_normal" } });
    assert.equal(ok.status, 200);
  }
  const sixth = await api("/api/account/consume", token, { method: "POST", body: { mode: "gpu_normal" } });
  assert.equal(sixth.status, 429);
  assert.equal(sixth.data.limit, "daily");
  assert.equal(sixth.data.usage.day.used, 5);

  const maxOnly = await api("/api/account/consume", token, { method: "POST", body: { mode: "gpu_slow" } });
  assert.equal(maxOnly.status, 403);
  assert.equal(maxOnly.data.requiredPlan, "max");
});

test("referral link tracks sign-up and crypto top-ups require a signed-in account", async () => {
  const referrer = await login({ sub: "ref-sub", email: "referrer@example.com" });
  const friend = await login({ sub: "friend-sub", email: "friend@example.com", ref: referrer.profile.referral.code });
  assert.notEqual(friend.profile.user.id, referrer.profile.user.id);
  const profile = await api("/api/account/profile", referrer.token);
  assert.equal(profile.data.profile.referral.invited, 1);
  assert.equal(profile.data.profile.referral.completed, 0);

  assert.equal(profile.data.profile.billing.balanceCents, 0);
  const anonymous = await api("/api/billing/topups", "", {
    method: "POST",
    body: { amountCents: 1000, currency: "btc" },
  });
  assert.equal(anonymous.status, 401);
});

test("Max team: 5 seats, shared access, email check, removal, and downgrade", async () => {
  const owner = await login({ sub: "owner-sub", email: "owner@example.com" });
  await accounts.updatePlan(owner.profile.user.id, "max", { status: "active" });
  let ownerProfile = (await api("/api/account/profile", owner.token)).data.profile;
  assert.equal(ownerProfile.plan.id, "max");

  const mate = await login({ sub: "mate-sub", email: "mate@example.com" });
  const invite = await api("/api/account/team/invite", owner.token, {
    method: "POST",
    body: { email: "mate@example.com" },
  });
  assert.equal(invite.status, 200);
  const inviteToken = new URL(invite.data.inviteUrl).searchParams.get("team");
  assert.ok(inviteToken);
  assert.equal(invite.data.seatLimit, 5);

  // Wrong email cannot accept.
  const wrongUser = await login({ sub: "wrong-sub", email: "wrong@example.com" });
  const wrongAccept = await api("/api/account/team/accept", wrongUser.token, {
    method: "POST",
    body: { token: inviteToken },
  });
  assert.equal(wrongAccept.status, 403);
  assert.equal(wrongAccept.data.error, "email_mismatch");

  const accept = await api("/api/account/team/accept", mate.token, {
    method: "POST",
    body: { token: inviteToken },
  });
  assert.equal(accept.status, 200);
  assert.equal(accept.data.profile.plan.id, "max");
  assert.equal(accept.data.profile.plan.viaTeam, true);
  assert.equal(accept.data.profile.entitlements.monthlyLimit, null);
  assert.ok(accept.data.profile.entitlements.modes.includes("gpu_slow"));
  assert.equal(accept.data.profile.team.role, "member");

  // A member shares the unlimited plan.
  for (let i = 0; i < 3; i++) {
    const gen = await api("/api/account/consume", mate.token, { method: "POST", body: { mode: "gpu_slow" } });
    assert.equal(gen.status, 200);
  }

  // Reusing the invite token fails.
  const reuse = await api("/api/account/team/accept", mate.token, { method: "POST", body: { token: inviteToken } });
  assert.equal(reuse.status, 409);

  // Seats: owner + mate = 2 used, 3 invites allowed, the next is rejected.
  for (const email of ["s1@example.com", "s2@example.com", "s3@example.com"]) {
    const res = await api("/api/account/team/invite", owner.token, { method: "POST", body: { email } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
  }
  const full = await api("/api/account/team/invite", owner.token, { method: "POST", body: { email: "s4@example.com" } });
  assert.equal(full.status, 409);
  assert.equal(full.data.error, "team_full");

  // A member cannot join another team.
  const otherOwner = await login({ sub: "other-owner-sub", email: "otherowner@example.com" });
  await accounts.updatePlan(otherOwner.profile.user.id, "max", { status: "active" });
  const otherInvite = await api("/api/account/team/invite", otherOwner.token, {
    method: "POST",
    body: { email: "mate@example.com" },
  });
  const otherToken = new URL(otherInvite.data.inviteUrl).searchParams.get("team");
  const doubleTeam = await api("/api/account/team/accept", mate.token, { method: "POST", body: { token: otherToken } });
  assert.equal(doubleTeam.status, 409);
  assert.equal(doubleTeam.data.error, "in_other_team");

  // Owner removes the member -> access returns to Free.
  const mateId = mate.profile.user.id;
  const remove = await api(`/api/account/team/members/${mateId}`, owner.token, { method: "DELETE" });
  assert.equal(remove.status, 200);
  const mateAfter = await api("/api/account/profile", mate.token);
  assert.equal(mateAfter.data.profile.plan.id, "free");

  // Re-invite and accept, then support downgrades the owner:
  // shared access ends for every member.
  const reInvite = await api("/api/account/team/invite", owner.token, {
    method: "POST",
    body: { email: "mate@example.com" },
  });
  const reToken = new URL(reInvite.data.inviteUrl).searchParams.get("team");
  assert.equal((await api("/api/account/team/accept", mate.token, { method: "POST", body: { token: reToken } })).status, 200);
  await accounts.updatePlan(owner.profile.user.id, "free", { status: "active" });
  ownerProfile = (await api("/api/account/profile", owner.token)).data.profile;
  assert.equal(ownerProfile.plan.id, "free");
  assert.equal(ownerProfile.team.members.length, 1, "only the owner remains");
  assert.equal(ownerProfile.team.pendingInvites, 0);
  const mateDowngraded = await api("/api/account/profile", mate.token);
  assert.equal(mateDowngraded.data.profile.plan.id, "free");
});
