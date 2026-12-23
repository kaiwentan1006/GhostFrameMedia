/**
 * Accounts, device identity, plan quotas, referrals and teams.
 *
 * All timestamps that are compared (expiries) are written as ISO strings so
 * they compare and parse consistently. Every mutation that must not race uses
 * a single conditional SQL statement (quota claim, unique indexes).
 */

import crypto from "node:crypto";
import { db } from "./db.js";
import { siteUrl } from "./config.js";
import {
  PLANS,
  entitlementsFor,
  minimumPlanFor,
  minimumPlanForMode,
  normalizeMode,
  publicPlans,
} from "./plans.js";

export class AccountError extends Error {
  constructor(code, status, message, details = {}) {
    super(message);
    this.name = "AccountError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
const DEVICE_HASH_RE = /^[a-f0-9]{64}$/;
const COMPONENT_RE = /^[a-f0-9]{16,128}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const SESSION_TTL_DAYS = Object.freeze({ web: 30, desktop: 90 });
export const DEVICE_REQUEST_TTL_MS = 15 * 60 * 1000;
export const LOGIN_CODE_TTL_MS = 10 * 60 * 1000;
export const TEAM_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

const nowIso = () => new Date().toISOString();
const plusMs = (ms) => new Date(Date.now() + ms).toISOString();
const expired = (isoValue) => !isoValue || Date.parse(isoValue) <= Date.now();
const normEmail = (value) => {
  const text = String(value ?? "").trim().toLowerCase();
  return text && EMAIL_RE.test(text) ? text : null;
};

function planIsActive(user) {
  if (!user || user.planStatus !== "active" || !PLANS[user.plan]) return false;
  if (user.plan === "free" || !user.planRenewsAt) return true;
  const expiresAt = Date.parse(user.planRenewsAt);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

function addOneMonth(value) {
  const date = new Date(value);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date;
}

export function randomCode(length = 8) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token ?? "")).digest("hex");
}

function randomToken() {
  return crypto.randomBytes(32).toString("hex");
}

function toUser(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    email: row.email ?? null,
    emailNorm: row.email_norm ?? null,
    name: row.name ?? null,
    avatarUrl: row.avatar_url ?? null,
    plan: row.plan || "free",
    planStatus: row.plan_status || "active",
    planRenewsAt: row.plan_renews_at ?? null,
    creditBalanceCents: Number(row.credit_balance_cents || 0),
    autoRenew: Number(row.auto_renew || 0) === 1,
    referralCode: row.referral_code,
    referredBy: row.referred_by ?? null,
    createdAt: row.created_at,
  };
}

async function one(sql, args = []) {
  const result = await db.execute({ sql, args });
  return result.rows[0] ?? null;
}

async function run(sql, args = []) {
  return db.execute({ sql, args });
}

// ------------------------------------------------------------------ users

export async function getUserById(id) {
  if (!id) return null;
  return toUser(await one("SELECT * FROM users WHERE id = ?", [id]));
}

async function getUserByEmailNorm(emailNorm) {
  if (!emailNorm) return null;
  return toUser(await one("SELECT * FROM users WHERE email_norm = ?", [emailNorm]));
}

async function getUserByReferralCode(code) {
  const value = String(code ?? "").trim().toUpperCase();
  if (!value) return null;
  return toUser(await one("SELECT * FROM users WHERE referral_code = ?", [value]));
}

async function uniqueReferralCode() {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomCode(8);
    const existing = await one("SELECT id FROM users WHERE referral_code = ?", [code]);
    if (!existing) return code;
  }
  return randomCode(10);
}

async function createUser({ email = null, name = null, avatarUrl = null, refCode = null }) {
  const emailNorm = normEmail(email);
  if (emailNorm) {
    const existing = await getUserByEmailNorm(emailNorm);
    if (existing) return { user: existing, created: false };
  }
  const id = crypto.randomUUID();
  const referralCode = await uniqueReferralCode();
  let referrer = null;
  if (refCode) {
    const candidate = await getUserByReferralCode(refCode);
    if (candidate && candidate.id !== id) referrer = candidate;
  }
  await run(
    `INSERT INTO users (id, email, email_norm, name, avatar_url, plan, plan_status, referral_code, referred_by)
     VALUES (?, ?, ?, ?, ?, 'free', 'active', ?, ?)`,
    [id, emailNorm ? String(email).trim() : null, emailNorm, name || null, avatarUrl || null, referralCode, referrer ? referrer.id : null]
  );
  if (referrer) {
    await run(
      `INSERT OR IGNORE INTO referrals (id, referrer_user_id, invitee_user_id, status)
       VALUES (?, ?, ?, 'pending')`,
      [crypto.randomUUID(), referrer.id, id]
    );
  }
  return { user: await getUserById(id), created: true };
}

/**
 * Resolve an OAuth profile to one account.
 *
 * Rules that keep "one person, one account":
 *  - a provider account is linked to exactly one GhostFrame account;
 *  - a verified email links providers to the same account;
 *  - a desktop device can only ever be bound to one account (checked by the
 *    caller through bindDeviceToUser).
 */
export async function findOrCreateUserForOAuth(provider, profile, { refCode = null } = {}) {
  const providerUserId = String(profile?.providerUserId ?? "").trim();
  if (!provider || !providerUserId) throw new AccountError("oauth_invalid", 400, "Sign-in did not return an account id.");
  const linked = await one(
    "SELECT user_id FROM oauth_accounts WHERE provider = ? AND provider_user_id = ?",
    [provider, providerUserId]
  );
  if (linked) {
    const user = await getUserById(linked.user_id);
    if (user) return { user, created: false };
  }
  const emailNorm = normEmail(profile.email);
  let user = null;
  let created = false;
  if (emailNorm) {
    const byEmail = await getUserByEmailNorm(emailNorm);
    if (byEmail) user = byEmail;
  }
  if (!user) {
    const result = await createUser({
      email: profile.email || null,
      name: profile.name || null,
      avatarUrl: profile.avatarUrl || null,
      refCode,
    });
    user = result.user;
    created = result.created;
  }
  await run(
    `INSERT OR IGNORE INTO oauth_accounts (provider, provider_user_id, user_id, email_norm)
     VALUES (?, ?, ?, ?)`,
    [provider, providerUserId, user.id, emailNorm]
  );
  return { user, created };
}

// --------------------------------------------------------------- sessions

export async function createSession(userId, { kind = "web", deviceHash = null } = {}) {
  const token = randomToken();
  const days = SESSION_TTL_DAYS[kind] ?? SESSION_TTL_DAYS.web;
  const expiresAt = plusMs(days * 24 * 60 * 60 * 1000);
  await run(
    `INSERT INTO account_sessions (token_hash, user_id, kind, device_hash, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [hashToken(token), userId, kind, deviceHash, expiresAt]
  );
  return { token, expiresAt };
}

export async function getSession(rawToken) {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = await one("SELECT * FROM account_sessions WHERE token_hash = ?", [tokenHash]);
  if (!row) return null;
  if (expired(row.expires_at)) {
    await run("DELETE FROM account_sessions WHERE token_hash = ?", [tokenHash]);
    return null;
  }
  const user = await getUserById(row.user_id);
  if (!user) return null;
  return {
    session: { tokenHash, kind: row.kind, deviceHash: row.device_hash ?? null, expiresAt: row.expires_at },
    user,
  };
}

export async function deleteSession(rawToken) {
  if (!rawToken) return;
  await run("DELETE FROM account_sessions WHERE token_hash = ?", [hashToken(rawToken)]);
}

export async function deleteAllSessions(userId) {
  await run("DELETE FROM account_sessions WHERE user_id = ?", [String(userId)]);
}

// ----------------------------------------------------------- login codes

export async function createLoginCode(userId) {
  const code = randomToken();
  const expiresAt = plusMs(LOGIN_CODE_TTL_MS);
  await run(
    "INSERT INTO login_codes (code_hash, user_id, expires_at) VALUES (?, ?, ?)",
    [hashToken(code), userId, expiresAt]
  );
  return code;
}

export async function exchangeLoginCode(code) {
  const codeHash = hashToken(code);
  const row = await one("SELECT * FROM login_codes WHERE code_hash = ?", [codeHash]);
  if (!row || row.used_at || expired(row.expires_at)) {
    throw new AccountError("invalid_code", 400, "This sign-in link has expired. Try signing in again.");
  }
  const claimed = await run(
    "UPDATE login_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL",
    [nowIso(), codeHash]
  );
  if (Number(claimed.rowsAffected ?? 0) !== 1) {
    throw new AccountError("invalid_code", 400, "This sign-in link was already used.");
  }
  const session = await createSession(row.user_id, { kind: "web" });
  const user = await getUserById(row.user_id);
  return { token: session.token, expiresAt: session.expiresAt, user };
}

// ------------------------------------------------------- device identity

export async function getDeviceBinding(deviceHash) {
  return one("SELECT * FROM device_bindings WHERE device_hash = ?", [deviceHash]);
}

async function bindDeviceToUser(deviceHash, userId) {
  const existing = await getDeviceBinding(deviceHash);
  if (existing && String(existing.user_id) !== String(userId)) {
    throw new AccountError(
      "device_bound",
      409,
      "This device is already linked to a different GhostFrame account. Sign in with that account to continue."
    );
  }
  if (!existing) {
    await run(
      "INSERT OR IGNORE INTO device_bindings (device_hash, user_id) VALUES (?, ?)",
      [deviceHash, userId]
    );
    const raced = await getDeviceBinding(deviceHash);
    if (raced && String(raced.user_id) !== String(userId)) {
      throw new AccountError("device_bound", 409, "This device is already linked to a different GhostFrame account.");
    }
  }
}

function validateDeviceInput(deviceId, components) {
  const hash = String(deviceId ?? "").trim().toLowerCase();
  if (!DEVICE_HASH_RE.test(hash)) {
    throw new AccountError("invalid_device", 400, "A valid device identity is required.");
  }
  if (!Array.isArray(components) || components.length < 3 || components.length > 8) {
    throw new AccountError("invalid_device", 400, "At least three device identifiers are required.");
  }
  for (const part of components) {
    if (!COMPONENT_RE.test(String(part ?? "").trim().toLowerCase())) {
      throw new AccountError("invalid_device", 400, "A device identifier has an invalid format.");
    }
  }
  return hash;
}

/** Start a desktop sign-in: the browser approves this one-time code. */
export async function startDeviceRequest({ deviceId, components, appVersion = null }) {
  const deviceHash = validateDeviceInput(deviceId, components);
  // One pending request per device: older ones are replaced.
  await run(
    "UPDATE device_requests SET status = 'expired' WHERE device_hash = ? AND status = 'pending'",
    [deviceHash]
  );
  let code = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    code = randomCode(8);
    const clash = await one("SELECT code FROM device_requests WHERE code = ?", [code]);
    if (!clash) break;
  }
  const expiresAt = plusMs(DEVICE_REQUEST_TTL_MS);
  await run(
    `INSERT INTO device_requests (code, device_hash, components, app_version, status, expires_at)
     VALUES (?, ?, ?, ?, 'pending', ?)`,
    [code, deviceHash, JSON.stringify(components), String(appVersion ?? "").slice(0, 32) || null, expiresAt]
  );
  return { code, expiresAt, loginUrl: `${siteUrl()}/account/?device=${code}` };
}

export async function getDeviceRequest(code) {
  const value = String(code ?? "").trim().toUpperCase();
  if (!value) return null;
  return one("SELECT * FROM device_requests WHERE code = ?", [value]);
}

/** Called from the OAuth callback: bind the device and approve the request. */
export async function approveDeviceRequest(code, userId) {
  const request = await getDeviceRequest(code);
  if (!request) throw new AccountError("device_request_not_found", 404, "This sign-in request was not found.");
  if (request.status === "expired" || (request.status === "pending" && expired(request.expires_at))) {
    await run("UPDATE device_requests SET status = 'expired' WHERE code = ?", [request.code]);
    throw new AccountError("device_expired", 410, "This sign-in request has expired. Start sign-in again from the app.");
  }
  if (request.status === "approved" && String(request.user_id) === String(userId)) {
    return request;
  }
  if (request.status !== "pending") {
    throw new AccountError("device_request_used", 409, "This sign-in request was already handled.");
  }
  await bindDeviceToUser(request.device_hash, userId);
  await run(
    "UPDATE device_requests SET status = 'approved', user_id = ?, approved_at = ? WHERE code = ?",
    [userId, nowIso(), request.code]
  );
  return getDeviceRequest(request.code);
}

/** Desktop polling endpoint. Returns a status object; never leaks another device's request. */
export async function pollDeviceRequest({ code, deviceId }) {
  const request = await getDeviceRequest(code);
  if (!request) throw new AccountError("device_request_not_found", 404, "Sign-in request not found.");
  const deviceHash = String(deviceId ?? "").trim().toLowerCase();
  if (!DEVICE_HASH_RE.test(deviceHash) || deviceHash !== request.device_hash) {
    throw new AccountError("device_mismatch", 403, "Device identity does not match this sign-in request.");
  }
  if (request.status === "pending") {
    if (expired(request.expires_at)) {
      await run("UPDATE device_requests SET status = 'expired' WHERE code = ?", [request.code]);
      return { status: "expired" };
    }
    return { status: "pending" };
  }
  if (request.status === "approved") {
    if (expired(request.expires_at)) {
      await run("UPDATE device_requests SET status = 'expired' WHERE code = ?", [request.code]);
      return { status: "expired" };
    }
    const claimed = await run(
      "UPDATE device_requests SET status = 'consumed', consumed_at = ? WHERE code = ? AND status = 'approved'",
      [nowIso(), request.code]
    );
    if (Number(claimed.rowsAffected ?? 0) !== 1) return { status: "consumed" };
    const session = await createSession(request.user_id, { kind: "desktop", deviceHash });
    const user = await getUserById(request.user_id);
    return {
      status: "approved",
      token: session.token,
      expiresAt: session.expiresAt,
      profile: await buildProfile(user),
    };
  }
  return { status: request.status };
}

// -------------------------------------------------------------- access

async function findTeamMembership(userId) {
  return one(
    `SELECT tm.team_id as teamId, t.owner_user_id as ownerUserId
       FROM team_members tm JOIN teams t ON t.id = tm.team_id
      WHERE tm.user_id = ? AND tm.role = 'member' LIMIT 1`,
    [userId]
  );
}

function inactiveAccess(ownPlan) {
  return { planId: ownPlan, ownPlan, viaTeam: null, ...entitlementsFor(ownPlan) };
}

/** Effective entitlements: own plan, or a Max owner's plan when sharing a team. */
export async function resolveAccess(user) {
  if (!user) throw new AccountError("unauthorized", 401, "Sign in to continue.");
  const ownActive = planIsActive(user);
  const ownPlan = ownActive ? user.plan : "free";
  if (ownPlan === "max") return { planId: "max", ownPlan, viaTeam: null, ...entitlementsFor("max") };
  const membership = await findTeamMembership(user.id);
  if (membership) {
    const owner = await getUserById(membership.ownerUserId);
    if (owner && owner.plan === "max" && planIsActive(owner)) {
      return { planId: "max", ownPlan, viaTeam: membership.teamId, ...entitlementsFor("max") };
    }
  }
  return inactiveAccess(ownPlan);
}

// ------------------------------------------------------------- quota

function usageKeys(now = new Date()) {
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const dayKey = `${monthKey}-${String(now.getUTCDate()).padStart(2, "0")}`;
  return { monthKey, dayKey };
}

function formatUsage(row, monthlyLimit, dailyLimit, keys = usageKeys()) {
  const sameMonth = row && row.month_key === keys.monthKey;
  const sameDay = row && row.day_key === keys.dayKey;
  return {
    month: { key: keys.monthKey, used: sameMonth ? Number(row.month_count) : 0, limit: monthlyLimit },
    day: { key: keys.dayKey, used: sameDay ? Number(row.day_count) : 0, limit: dailyLimit },
  };
}

export async function usageFor(userId, access) {
  const row = await one("SELECT * FROM usage_counters WHERE user_id = ?", [userId]);
  return formatUsage(row, access.monthlyLimit, access.dailyLimit);
}

/**
 * Claim one generation for `mode`. Enforces the plan's mode access,
 * regeneration access and monthly/daily quotas.
 */
export async function consumeGeneration(user, { mode, regenerate = false } = {}) {
  const access = await resolveAccess(user);
  const canonical = normalizeMode(mode);
  if (!canonical) throw new AccountError("unknown_mode", 400, "Unknown processing mode.");
  if (!access.modes.includes(canonical)) {
    const requiredPlan = minimumPlanForMode(canonical);
    throw new AccountError(
      "mode_not_allowed",
      403,
      `${PLANS[access.planId].name} does not include ${canonical.replace("_", " ")}. Upgrade to ${PLANS[requiredPlan].name} to use it.`,
      { plan: access.planId, mode: canonical, requiredPlan }
    );
  }
  if (regenerate && !access.regenerate) {
    throw new AccountError(
      "feature_not_allowed",
      403,
      "Regeneration is available on Premium and Max.",
      { plan: access.planId, feature: "regenerate", requiredPlan: minimumPlanFor("regenerate") }
    );
  }
  const unlimited = access.monthlyLimit === null && access.dailyLimit === null;
  if (unlimited) {
    return {
      allowed: true,
      mode: canonical,
      plan: access.planId,
      viaTeam: access.viaTeam,
      usage: await usageFor(user.id, access),
      remaining: { month: null, day: null },
    };
  }
  const keys = usageKeys();
  const monthlyCap = access.monthlyLimit ?? 1_000_000_000;
  const dailyCap = access.dailyLimit ?? 1_000_000_000;
  await run(
    `INSERT OR IGNORE INTO usage_counters (user_id, month_key, day_key, month_count, day_count)
     VALUES (?, ?, ?, 0, 0)`,
    [user.id, keys.monthKey, keys.dayKey]
  );
  const claimed = await run(
    `UPDATE usage_counters
        SET month_count = CASE WHEN month_key = ? THEN month_count + 1 ELSE 1 END,
            day_count = CASE WHEN day_key = ? THEN day_count + 1 ELSE 1 END,
            month_key = ?, day_key = ?, updated_at = ?
      WHERE user_id = ?
        AND (CASE WHEN month_key = ? THEN month_count ELSE 0 END) < ?
        AND (CASE WHEN day_key = ? THEN day_count ELSE 0 END) < ?`,
    [
      keys.monthKey,
      keys.dayKey,
      keys.monthKey,
      keys.dayKey,
      nowIso(),
      user.id,
      keys.monthKey,
      monthlyCap,
      keys.dayKey,
      dailyCap,
    ]
  );
  const row = await one("SELECT * FROM usage_counters WHERE user_id = ?", [user.id]);
  const usage = formatUsage(row, access.monthlyLimit, access.dailyLimit, keys);
  if (Number(claimed.rowsAffected ?? 0) !== 1) {
    const monthFull = access.monthlyLimit !== null && usage.month.used >= access.monthlyLimit;
    const dayFull = access.dailyLimit !== null && usage.day.used >= access.dailyLimit;
    const reason = dayFull ? "daily" : monthFull ? "monthly" : "quota";
    const message = dayFull
      ? `Daily limit reached (${access.dailyLimit} per day on ${PLANS[access.planId].name}). It resets at midnight UTC.`
      : `Monthly limit reached (${access.monthlyLimit} per month on ${PLANS[access.planId].name}). Upgrade for more generations.`;
    throw new AccountError("quota_exhausted", 429, message, {
      plan: access.planId,
      limit: reason,
      usage,
      upgradeTo: access.planId === "free" ? "premium" : access.planId === "premium" ? "max" : null,
    });
  }
  return {
    allowed: true,
    mode: canonical,
    plan: access.planId,
    viaTeam: access.viaTeam,
    usage,
    remaining: {
      month: access.monthlyLimit === null ? null : Math.max(0, access.monthlyLimit - usage.month.used),
      day: access.dailyLimit === null ? null : Math.max(0, access.dailyLimit - usage.day.used),
    },
  };
}

// ------------------------------------------------------ plans & teams

export async function ensureTeamForOwner(ownerId) {
  const existing = await one("SELECT * FROM teams WHERE owner_user_id = ?", [ownerId]);
  if (existing) return existing;
  const owner = await getUserById(ownerId);
  if (!owner) return null;
  const id = crypto.randomUUID();
  const label = (owner.name || owner.email || "GhostFrame").split("@")[0];
  await run(
    "INSERT INTO teams (id, owner_user_id, name, seat_limit) VALUES (?, ?, ?, ?)",
    [id, ownerId, `${label}'s team`, PLANS.max.teamSeats]
  );
  await run(
    "INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, 'owner')",
    [id, ownerId]
  );
  return one("SELECT * FROM teams WHERE id = ?", [id]);
}

async function revokeTeamSharedAccess(ownerId) {
  const team = await one("SELECT * FROM teams WHERE owner_user_id = ?", [ownerId]);
  if (!team) return;
  await run("DELETE FROM team_members WHERE team_id = ? AND role = 'member'", [team.id]);
  await run("UPDATE team_invites SET status = 'revoked' WHERE team_id = ? AND status = 'pending'", [team.id]);
}

/**
 * Apply a plan change. Moving to Max creates the team; leaving Max removes
 * every member and pending invite so shared access ends with the plan.
 */
export async function updatePlan(userId, planId, { status = "active", renewsAt = null } = {}) {
  if (!PLANS[planId]) throw new AccountError("unknown_plan", 400, "Unknown plan.");
  const user = await getUserById(userId);
  if (!user) throw new AccountError("not_found", 404, "Account not found.");
  const wasMaxActive = user.plan === "max" && user.planStatus === "active";
  await run(
    `UPDATE users
        SET plan = ?, plan_status = ?, plan_renews_at = ?,
            updated_at = ?
      WHERE id = ?`,
    [
      planId,
      status,
      renewsAt,
      nowIso(),
      userId,
    ]
  );
  if (planId === "max" && status === "active") {
    await ensureTeamForOwner(userId);
  } else if (wasMaxActive) {
    await revokeTeamSharedAccess(userId);
  }
}

/** Purchase or extend one paid month using the account's internal credit balance. */
export async function purchasePlanWithCredits(userId, planId, options = {}) {
  if (planId !== "premium" && planId !== "max") {
    throw new AccountError("unknown_plan", 400, "Choose Premium or Max.");
  }

  const tx = await db.transaction("write");
  let previousPlan;
  let purchase;
  try {
    const userResult = await tx.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [userId] });
    const row = userResult.rows[0];
    if (!row) throw new AccountError("not_found", 404, "Account not found.");
    if (Object.hasOwn(options, "expectedPlanRenewsAt")) {
      const expected = options.expectedPlanRenewsAt == null ? null : String(options.expectedPlanRenewsAt);
      const actual = row.plan_renews_at == null ? null : String(row.plan_renews_at);
      if (expected !== actual) {
        throw new AccountError("plan_changed", 409, "Your plan changed in another request. Refresh the account page and try again.");
      }
    }
    const user = toUser(row);
    const membershipResult = await tx.execute({
      sql: "SELECT team_id FROM team_members WHERE user_id = ? AND role = 'member' LIMIT 1",
      args: [userId],
    });
    if (membershipResult.rows[0]) {
      throw new AccountError("team_member_billing", 409, "Leave your current team before buying a separate plan.");
    }

    const currentActive = planIsActive(user);
    if (currentActive && user.plan === "max" && planId === "premium") {
      throw new AccountError("plan_downgrade_blocked", 409, "Your Max plan is active. You can choose Premium after it expires.");
    }

    const baseCents = Math.round(PLANS[planId].priceMonthly * 100);
    const rewardResult = await tx.execute({
      sql: "SELECT id, percent FROM referral_rewards WHERE user_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1",
      args: [userId],
    });
    const reward = rewardResult.rows[0] ?? null;
    const discountPercent = reward ? Math.min(100, Math.max(0, Number(reward.percent) || 0)) : 0;
    const chargeCents = Math.max(0, Math.round((baseCents * (100 - discountPercent)) / 100));
    const balanceBefore = Number(row.credit_balance_cents || 0);
    if (balanceBefore < chargeCents) {
      throw new AccountError("insufficient_credit", 409, "Your credit balance is too low for this plan.", {
        balanceCents: balanceBefore,
        requiredCents: chargeCents,
      });
    }

    previousPlan = user.plan;
    const now = new Date();
    const currentExpiry = Date.parse(user.planRenewsAt || "");
    const extendsSamePlan = currentActive && user.plan === planId && currentExpiry > now.getTime();
    const termStart = extendsSamePlan ? new Date(currentExpiry) : now;
    const renewsAt = addOneMonth(termStart).toISOString();
    const balanceAfter = balanceBefore - chargeCents;
    const referenceId = crypto.randomUUID();
    await tx.execute({
      sql: `UPDATE users
               SET plan = ?, plan_status = 'active', plan_renews_at = ?, auto_renew = 1,
                   credit_balance_cents = ?, updated_at = ?
             WHERE id = ?`,
      args: [planId, renewsAt, balanceAfter, nowIso(), userId],
    });
    await tx.execute({
      sql: `INSERT INTO credit_ledger
              (id, user_id, entry_type, amount_cents, balance_after_cents, reference_type, reference_id)
            VALUES (?, ?, 'plan_purchase', ?, ?, 'plan_purchase', ?)`,
      args: [crypto.randomUUID(), userId, -chargeCents, balanceAfter, referenceId],
    });
    if (reward && discountPercent > 0) {
      const applied = await tx.execute({
        sql: "UPDATE referral_rewards SET status = 'applied', applied_at = ? WHERE id = ? AND status = 'available'",
        args: [nowIso(), reward.id],
      });
      if (Number(applied.rowsAffected ?? 0) !== 1) {
        throw new AccountError("reward_unavailable", 409, "Your referral reward was just used. Refresh and try again.");
      }
    }
    await tx.commit();
    purchase = { plan: planId, chargedCents: chargeCents, discountPercent, balanceCents: balanceAfter, renewsAt };
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // The transaction may already have been rolled back or committed.
    }
    throw error;
  } finally {
    tx.close();
  }

  if (planId === "max") {
    await ensureTeamForOwner(userId);
  } else if (previousPlan === "max") {
    await revokeTeamSharedAccess(userId);
  }
  return purchase;
}

export async function setAutoRenew(userId, enabled) {
  const user = await getUserById(userId);
  if (!user) throw new AccountError("not_found", 404, "Account not found.");
  if (user.plan === "free") {
    throw new AccountError("plan_required", 409, "Buy a paid plan before changing auto-renewal.");
  }
  if (enabled && !planIsActive(user)) {
    throw new AccountError("plan_expired", 409, "Buy a paid plan again to turn auto-renewal on.");
  }
  await run("UPDATE users SET auto_renew = ?, updated_at = ? WHERE id = ?", [enabled ? 1 : 0, nowIso(), userId]);
  return getUserById(userId);
}

let renewalRunInProgress = false;

/** Renew paid plans from account credit when their current term ends. */
export async function processPlanRenewals() {
  if (renewalRunInProgress) return 0;
  renewalRunInProgress = true;
  try {
    return await runPlanRenewals();
  } finally {
    renewalRunInProgress = false;
  }
}

async function runPlanRenewals() {
  const due = await db.execute({
    sql: `SELECT id FROM users
           WHERE plan IN ('premium', 'max') AND plan_status = 'active'
             AND auto_renew = 1 AND plan_renews_at IS NOT NULL AND plan_renews_at <= ?`,
    args: [nowIso()],
  });
  let renewed = 0;
  for (const candidate of due.rows) {
    let tx;
    try {
      tx = await db.transaction("write");
      const userResult = await tx.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [candidate.id] });
      const row = userResult.rows[0];
      if (
        !row ||
        Number(row.auto_renew) !== 1 ||
        row.plan_status !== "active" ||
        !row.plan_renews_at ||
        Date.parse(row.plan_renews_at) > Date.now() ||
        !PLANS[row.plan]
      ) {
        await tx.commit();
        continue;
      }
      const chargeCents = Math.round(PLANS[row.plan].priceMonthly * 100);
      const balanceBefore = Number(row.credit_balance_cents || 0);
      if (balanceBefore < chargeCents) {
        await tx.execute({
          sql: "UPDATE users SET plan_status = 'expired', auto_renew = 0, updated_at = ? WHERE id = ?",
          args: [nowIso(), row.id],
        });
        if (row.plan === "max") {
          const teamResult = await tx.execute({
            sql: "SELECT id FROM teams WHERE owner_user_id = ?",
            args: [row.id],
          });
          const teamId = teamResult.rows[0]?.id;
          if (teamId) {
            await tx.execute({
              sql: "DELETE FROM team_members WHERE team_id = ? AND role = 'member'",
              args: [teamId],
            });
            await tx.execute({
              sql: "UPDATE team_invites SET status = 'revoked' WHERE team_id = ? AND status = 'pending'",
              args: [teamId],
            });
          }
        }
        await tx.commit();
        continue;
      }

      const balanceAfter = balanceBefore - chargeCents;
      const termStart = new Date(Math.max(Date.now(), Date.parse(row.plan_renews_at)));
      const renewsAt = addOneMonth(termStart).toISOString();
      await tx.execute({
        sql: "UPDATE users SET plan_status = 'active', plan_renews_at = ?, credit_balance_cents = ?, updated_at = ? WHERE id = ?",
        args: [renewsAt, balanceAfter, nowIso(), row.id],
      });
      await tx.execute({
        sql: `INSERT INTO credit_ledger
                (id, user_id, entry_type, amount_cents, balance_after_cents, reference_type, reference_id)
              VALUES (?, ?, 'plan_renewal', ?, ?, 'plan_renewal', ?)`,
        args: [crypto.randomUUID(), row.id, -chargeCents, balanceAfter, `${row.id}:${row.plan_renews_at}`],
      });
      await tx.commit();
      renewed += 1;
    } catch (error) {
      try {
        await tx.rollback();
      } catch {
        // The transaction may already have been rolled back or committed.
      }
      console.error("plan auto-renewal failed:", candidate.id, error?.message || error);
    } finally {
      tx?.close();
    }
  }
  return renewed;
}

// ------------------------------------------------------------ referrals

export async function referralSummary(user) {
  const invitedRow = await one(
    "SELECT COUNT(*) as n FROM referrals WHERE referrer_user_id = ?",
    [user.id]
  );
  const completedRow = await one(
    "SELECT COUNT(*) as n FROM referrals WHERE referrer_user_id = ? AND status = 'completed'",
    [user.id]
  );
  const rewardsRow = await one(
    "SELECT COUNT(*) as n FROM referral_rewards WHERE user_id = ? AND status = 'available'",
    [user.id]
  );
  const invited = Number(invitedRow?.n ?? 0);
  const completed = Number(completedRow?.n ?? 0);
  const rewardsAvailable = Number(rewardsRow?.n ?? 0);
  return {
    code: user.referralCode,
    url: `${siteUrl()}/account/?ref=${user.referralCode}`,
    invited,
    completed,
    rewardsAvailable,
    discountPercent: rewardsAvailable > 0 ? 50 : 0,
  };
}

async function createPendingReferral(referrerId, inviteeId) {
  await run(
    `INSERT OR IGNORE INTO referrals (id, referrer_user_id, invitee_user_id, status)
     VALUES (?, ?, ?, 'pending')`,
    [crypto.randomUUID(), referrerId, inviteeId]
  );
}

// ---------------------------------------------------------------- teams

async function teamById(teamId) {
  return one("SELECT * FROM teams WHERE id = ?", [teamId]);
}

export async function teamSummary(user, access) {
  let team = await one("SELECT * FROM teams WHERE owner_user_id = ?", [user.id]);
  let role = team ? "owner" : null;
  if (!team) {
    const membership = await findTeamMembership(user.id);
    if (membership) {
      team = await teamById(membership.teamId);
      role = team ? "member" : null;
    }
  }
  if (!team) return null;
  const owner = await getUserById(team.owner_user_id);
  const membersRows = await db.execute({
    sql: `SELECT tm.user_id as userId, tm.role as role, tm.joined_at as joinedAt, u.email, u.name, u.avatar_url as avatarUrl
            FROM team_members tm JOIN users u ON u.id = tm.user_id
           WHERE tm.team_id = ? ORDER BY CASE tm.role WHEN 'owner' THEN 0 ELSE 1 END, tm.joined_at ASC`,
    args: [team.id],
  });
  const members = membersRows.rows.map((row) => ({
    userId: String(row.userId),
    email: row.email ?? null,
    name: row.name ?? null,
    avatarUrl: row.avatarUrl ?? null,
    role: row.role,
    joinedAt: row.joinedAt,
  }));
  let invites = [];
  if (role === "owner") {
    const inviteRows = await db.execute({
      sql: "SELECT email_norm, created_at, expires_at FROM team_invites WHERE team_id = ? AND status = 'pending' ORDER BY created_at ASC",
      args: [team.id],
    });
    invites = inviteRows.rows
      .filter((row) => !expired(row.expires_at))
      .map((row) => ({ email: row.email_norm, createdAt: row.created_at, expiresAt: row.expires_at }));
  }
  const active = owner && owner.plan === "max" && planIsActive(owner);
  return {
    id: team.id,
    name: team.name,
    role,
    active: Boolean(active),
    owner: owner ? { name: owner.name, email: owner.email } : null,
    seatLimit: Number(team.seat_limit),
    seatsUsed: members.length,
    pendingInvites: invites.length,
    seatsAvailable: Math.max(0, Number(team.seat_limit) - members.length - invites.length),
    members,
    invites,
    viaTeam: Boolean(access?.viaTeam),
  };
}

export async function createTeamInvite(ownerUser, { email } = {}) {
  const emailNorm = normEmail(email);
  if (!emailNorm) throw new AccountError("invalid_email", 400, "Enter a valid email address to invite.");
  const access = await resolveAccess(ownerUser);
  if (ownerUser.plan !== "max" || !planIsActive(ownerUser) || access.viaTeam) {
    throw new AccountError("plan_required", 403, "Team invites need an active Max plan.", { requiredPlan: "max" });
  }
  const team = await ensureTeamForOwner(ownerUser.id);
  const membersResult = await db.execute({
    sql: "SELECT user_id FROM team_members WHERE team_id = ?",
    args: [team.id],
  });
  const memberIds = membersResult.rows.map((r) => String(r.user_id));
  if (memberIds.includes(ownerUser.id) === false) {
    await run("INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, 'owner')", [team.id, ownerUser.id]);
    memberIds.push(ownerUser.id);
  }
  const membersWithEmail = await db.execute({
    sql: "SELECT u.email_norm as emailNorm FROM team_members tm JOIN users u ON u.id = tm.user_id WHERE tm.team_id = ?",
    args: [team.id],
  });
  if (membersWithEmail.rows.some((row) => row.emailNorm === emailNorm)) {
    throw new AccountError("already_member", 409, "That person is already on your team.");
  }
  const pendingRows = await db.execute({
    sql: "SELECT email_norm, expires_at FROM team_invites WHERE team_id = ? AND status = 'pending'",
    args: [team.id],
  });
  const pending = pendingRows.rows.filter((row) => !expired(row.expires_at));
  if (pending.some((row) => row.email_norm === emailNorm)) {
    throw new AccountError("already_invited", 409, "That email already has a pending invite.");
  }
  const seatsUsed = memberIds.length + pending.length;
  const seatLimit = Number(team.seat_limit);
  if (seatsUsed >= seatLimit) {
    throw new AccountError("team_full", 409, `Your team is full (${seatLimit} seats including you).`, {
      seatsUsed,
      seatLimit,
    });
  }
  const token = randomToken();
  const expiresAt = plusMs(TEAM_INVITE_TTL_MS);
  await run(
    `INSERT INTO team_invites (token_hash, team_id, email_norm, created_by, status, expires_at)
     VALUES (?, ?, ?, ?, 'pending', ?)`,
    [hashToken(token), team.id, emailNorm, ownerUser.id, expiresAt]
  );
  return {
    inviteUrl: `${siteUrl()}/account/?team=${token}`,
    email: emailNorm,
    expiresAt,
    seatsUsed: seatsUsed + 1,
    seatLimit,
  };
}

export async function acceptTeamInvite(user, rawToken) {
  const tokenHash = hashToken(String(rawToken ?? "").trim());
  const invite = await one("SELECT * FROM team_invites WHERE token_hash = ?", [tokenHash]);
  if (!invite || invite.status === "revoked") {
    throw new AccountError("invalid_invite", 404, "This team invite is not valid.");
  }
  if (invite.status === "accepted") {
    throw new AccountError("invite_used", 409, "This team invite was already used.");
  }
  if (expired(invite.expires_at)) {
    throw new AccountError("invite_expired", 410, "This team invite has expired. Ask the owner for a new link.");
  }
  const team = await teamById(invite.team_id);
  if (!team) throw new AccountError("invalid_invite", 404, "This team no longer exists.");
  if (String(invite.created_by) === user.id || String(team.owner_user_id) === user.id) {
    throw new AccountError("owns_team", 409, "You cannot join your own team.");
  }
  const owner = await getUserById(team.owner_user_id);
  if (!owner || owner.plan !== "max" || !planIsActive(owner)) {
    throw new AccountError("team_inactive", 409, "The team owner no longer has an active Max plan.");
  }
  const membership = await findTeamMembership(user.id);
  if (membership && String(membership.teamId) === String(team.id)) {
    await run("UPDATE team_invites SET status = 'accepted', accepted_at = ? WHERE token_hash = ?", [nowIso(), tokenHash]);
    return teamSummary(user, await resolveAccess(user));
  }
  if (membership) {
    throw new AccountError("in_other_team", 409, "Leave your current team before joining another one.");
  }
  const owned = await one("SELECT id FROM teams WHERE owner_user_id = ?", [user.id]);
  if (owned) {
    throw new AccountError("owns_team", 409, "You already own a team and cannot join another one.");
  }
  if (invite.email_norm && user.emailNorm && invite.email_norm !== user.emailNorm) {
    throw new AccountError("email_mismatch", 403, "This invite was sent to a different email address. Sign in with that account.");
  }
  const countRow = await one("SELECT COUNT(*) as n FROM team_members WHERE team_id = ?", [team.id]);
  if (Number(countRow?.n ?? 0) >= Number(team.seat_limit)) {
    throw new AccountError("team_full", 409, "This team is already full.", { seatLimit: Number(team.seat_limit) });
  }
  await run("INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'member')", [team.id, user.id]);
  await run("UPDATE team_invites SET status = 'accepted', accepted_at = ? WHERE token_hash = ?", [nowIso(), tokenHash]);
  return teamSummary(user, await resolveAccess(user));
}

export async function removeTeamMember(ownerUser, memberUserId) {
  const team = await one("SELECT * FROM teams WHERE owner_user_id = ?", [ownerUser.id]);
  if (!team) throw new AccountError("no_team", 404, "You do not own a team.");
  if (String(memberUserId) === String(ownerUser.id)) {
    throw new AccountError("cannot_remove_owner", 400, "The team owner cannot be removed.");
  }
  const result = await run(
    "DELETE FROM team_members WHERE team_id = ? AND user_id = ? AND role = 'member'",
    [team.id, memberUserId]
  );
  if (Number(result.rowsAffected ?? 0) !== 1) {
    throw new AccountError("not_found", 404, "That member is not on your team.");
  }
  return teamSummary(ownerUser, await resolveAccess(ownerUser));
}

export async function leaveTeam(user) {
  const membership = await findTeamMembership(user.id);
  if (!membership) throw new AccountError("not_found", 404, "You are not on a team.");
  await run("DELETE FROM team_members WHERE team_id = ? AND user_id = ? AND role = 'member'", [
    membership.teamId,
    user.id,
  ]);
  return null;
}

// -------------------------------------------------------------- profile

export async function buildProfile(user, { billingConfigured = null } = {}) {
  if (!user) throw new AccountError("unauthorized", 401, "Sign in to continue.");
  const access = await resolveAccess(user);
  const plan = PLANS[access.planId];
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
    },
    plan: {
      id: access.planId,
      name: plan.name,
      priceMonthly: plan.priceMonthly,
      status: user.plan === "free" || planIsActive(user) ? user.planStatus : "expired",
      renewsAt: user.planRenewsAt,
      ownPlan: access.ownPlan,
      viaTeam: Boolean(access.viaTeam),
    },
    entitlements: {
      modes: [...access.modes],
      regenerate: access.regenerate,
      monthlyLimit: access.monthlyLimit,
      dailyLimit: access.dailyLimit,
      teamSeats: access.teamSeats,
    },
    usage: await usageFor(user.id, access),
    referral: await referralSummary(user),
    team: await teamSummary(user, access),
    plans: publicPlans(),
    billing: {
      balanceCents: user.creditBalanceCents,
      autoRenew: user.autoRenew,
      expiredPlan: user.plan !== "free" && !planIsActive(user) ? user.plan : null,
    },
    ...(billingConfigured === null ? {} : { billingConfigured }),
  };
}

export { createPendingReferral };
