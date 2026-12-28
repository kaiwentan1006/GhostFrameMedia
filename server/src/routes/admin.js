import crypto from "node:crypto";
import { Router } from "express";
import { db, hasAnyAdmin } from "../db.js";
import {
  createAdminUser,
  findAdminByUsername,
  verifyPassword,
  createSession,
  deleteSession,
} from "../auth.js";
import { setSessionCookie, clearSessionCookie } from "../middleware/session.js";
import { renderSetup, renderLogin } from "../views/auth-forms.js";
import { renderDashboard } from "../views/dashboard.js";
import { renderPresence } from "../views/presence.js";
import { renderUsersList, renderUserForm } from "../views/users.js";
import { PLAN_ORDER } from "../plans.js";
import { asyncHandler } from "../async-handler.js";

export const adminRouter = Router();
const BASE = "/ghostframemedia-admin";
const ONLINE_WINDOW_SQL = "datetime('now', '-150 seconds')";

function planId(value) {
  const id = String(value || "").trim().toLowerCase();
  return PLAN_ORDER.includes(id) ? id : "free";
}

function planStatus(value) {
  const status = String(value || "active").trim().toLowerCase();
  return ["active", "expired", "cancelled", "past_due"].includes(status) ? status : "active";
}

function checkbox(value) {
  if (value === true || value === 1) return 1;
  return ["1", "true", "on", "yes"].includes(String(value ?? "").trim().toLowerCase()) ? 1 : 0;
}

const ADMIN_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanEmail(value) {
  const email = String(value ?? "").trim().slice(0, 254);
  return email || null;
}

function validEmail(email) {
  return !email || ADMIN_EMAIL_RE.test(email);
}

function cleanRenewal(value) {
  const text = String(value ?? "").trim().slice(0, 64);
  if (!text) return { value: null, ok: true };
  return { value: text, ok: Number.isFinite(Date.parse(text)) };
}

function emailNorm(email) {
  return email ? email.toLowerCase() : null;
}

function creditCents(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

function referralCode() {
  return crypto.randomBytes(5).toString("hex").toUpperCase();
}

async function deleteUserCascade(userId) {
  const teams = await db.execute({ sql: "SELECT id FROM teams WHERE owner_user_id = ?", args: [userId] });
  for (const team of teams.rows) {
    await db.execute({ sql: "DELETE FROM team_members WHERE team_id = ?", args: [team.id] });
    await db.execute({ sql: "DELETE FROM team_invites WHERE team_id = ?", args: [team.id] });
  }
  await db.execute({ sql: "DELETE FROM team_invites WHERE created_by = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM team_members WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM teams WHERE owner_user_id = ?", args: [userId] });
  const referrals = await db.execute({
    sql: "SELECT id FROM referrals WHERE referrer_user_id = ? OR invitee_user_id = ?",
    args: [userId, userId],
  });
  for (const referral of referrals.rows) {
    await db.execute({ sql: "DELETE FROM referral_rewards WHERE referral_id = ?", args: [referral.id] });
  }
  await db.execute({ sql: "DELETE FROM referrals WHERE referrer_user_id = ? OR invitee_user_id = ?", args: [userId, userId] });
  await db.execute({ sql: "DELETE FROM referral_rewards WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM oauth_accounts WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM account_sessions WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM login_codes WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM device_requests WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM device_bindings WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM usage_counters WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM credit_ledger WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM crypto_topups WHERE user_id = ?", args: [userId] });
  await db.execute({ sql: "DELETE FROM users WHERE id = ?", args: [userId] });
}

adminRouter.get(`${BASE}/setup`, asyncHandler(async (req, res) => {
  if (await hasAnyAdmin()) return res.redirect(`${BASE}/login`);
  res.send(renderSetup());
}));

adminRouter.post(`${BASE}/setup`, asyncHandler(async (req, res) => {
  if (await hasAnyAdmin()) return res.redirect(`${BASE}/login`);
  const { username, password, password2 } = req.body ?? {};
  if (!username || !password || password.length < 10) {
    return res.status(400).send(renderSetup({ error: "Username and a 10+ character password are required." }));
  }
  if (password !== password2) {
    return res.status(400).send(renderSetup({ error: "Passwords do not match." }));
  }
  await createAdminUser(String(username).trim(), password);
  const user = await findAdminByUsername(String(username).trim());
  const session = await createSession(user.id);
  setSessionCookie(res, session.id, session.expiresAt);
  res.redirect(BASE);
}));

adminRouter.get(`${BASE}/login`, asyncHandler(async (req, res) => {
  if (!(await hasAnyAdmin())) return res.redirect(`${BASE}/setup`);
  if (req.adminUser) return res.redirect(BASE);
  res.send(renderLogin());
}));

adminRouter.post(`${BASE}/login`, asyncHandler(async (req, res) => {
  const { username, password } = req.body ?? {};
  const user = await findAdminByUsername(String(username ?? "").trim());
  const ok = user ? await verifyPassword(String(password ?? ""), user.password_hash) : false;
  if (!ok) {
    return res.status(401).send(renderLogin({ error: "Invalid username or password." }));
  }
  const session = await createSession(user.id);
  setSessionCookie(res, session.id, session.expiresAt);
  res.redirect(BASE);
}));

adminRouter.post(`${BASE}/logout`, asyncHandler(async (req, res) => {
  if (req.sessionId) await deleteSession(req.sessionId);
  clearSessionCookie(res);
  res.redirect(`${BASE}/login`);
}));

adminRouter.get(BASE, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);

  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 36500);
  const since = `-${days} days`;

  const [
    pageviews,
    uniqueVisitors,
    downloads,
    installs,
    activity,
    vpnCount,
    topCountries,
    topPages,
    topReferrers,
    daily,
    recentDownloads,
    recentVisitors,
    recentAppEvents,
    recentPresence,
    onlineNow,
    activeApp,
  ] = await Promise.all([
    db.execute({ sql: "SELECT COUNT(*) as n FROM visitors WHERE created_at >= datetime('now', ?)", args: [since] }),
    db.execute({ sql: "SELECT COUNT(DISTINCT visitor_id) as n FROM visitors WHERE created_at >= datetime('now', ?)", args: [since] }),
    db.execute({ sql: "SELECT COUNT(*) as n FROM downloads WHERE created_at >= datetime('now', ?)", args: [since] }),
    db.execute({ sql: "SELECT COUNT(DISTINCT install_id) as n FROM app_events WHERE created_at >= datetime('now', ?)", args: [since] }),
    db.execute({ sql: "SELECT COUNT(*) as n FROM app_events WHERE created_at >= datetime('now', ?)", args: [since] }),
    db.execute({ sql: "SELECT COUNT(*) as n FROM visitors WHERE is_proxy = 1 AND created_at >= datetime('now', ?)", args: [since] }),
    db.execute({
      sql: `SELECT COALESCE(NULLIF(country, ''), 'Unknown') as country, COUNT(*) as n,
                   COUNT(DISTINCT visitor_id) as visitors
            FROM visitors WHERE created_at >= datetime('now', ?)
            GROUP BY COALESCE(NULLIF(country, ''), 'Unknown') ORDER BY n DESC LIMIT 10`,
      args: [since],
    }),
    db.execute({
      sql: `SELECT COALESCE(NULLIF(path, ''), 'Unknown') as path, COUNT(*) as n,
                   COUNT(DISTINCT visitor_id) as visitors
            FROM visitors WHERE created_at >= datetime('now', ?)
            GROUP BY COALESCE(NULLIF(path, ''), 'Unknown') ORDER BY n DESC LIMIT 10`,
      args: [since],
    }),
    db.execute({
      sql: `SELECT CASE WHEN referrer IS NULL OR referrer = '' THEN 'direct' ELSE referrer END as referrer,
                   COUNT(*) as n
            FROM visitors WHERE created_at >= datetime('now', ?)
            GROUP BY CASE WHEN referrer IS NULL OR referrer = '' THEN 'direct' ELSE referrer END
            ORDER BY n DESC LIMIT 10`,
      args: [since],
    }),
    db.execute({
      sql: `SELECT date(created_at) as day, COUNT(*) as pageviews, COUNT(DISTINCT visitor_id) as visitors
            FROM visitors WHERE created_at >= datetime('now', ?)
            GROUP BY date(created_at) ORDER BY day DESC LIMIT 30`,
      args: [since],
    }),
    db.execute({
      sql: `SELECT created_at, ip, country FROM downloads
            WHERE created_at >= datetime('now', ?) ORDER BY created_at DESC LIMIT 25`,
      args: [since],
    }),
    db.execute({
      sql: `SELECT created_at, visitor_id, ip, country, city, isp, is_proxy, path, referrer FROM visitors
            WHERE created_at >= datetime('now', ?) ORDER BY created_at DESC LIMIT 50`,
      args: [since],
    }),
    db.execute({
      sql: `SELECT created_at, install_id, event_type, app_version, os_version, cpu_model, gpu_model, ram_gb, country FROM app_events
            WHERE created_at >= datetime('now', ?) ORDER BY created_at DESC LIMIT 50`,
      args: [since],
    }),
    db.execute({
      sql: `SELECT install_id, app_version, os_version, cpu_model, gpu_model, ram_gb, app_running, app_active, busy,
                   current_mode, current_stage, update_state, available_version,
                   CASE WHEN last_seen >= ${ONLINE_WINDOW_SQL} THEN 1 ELSE 0 END as online, last_seen
            FROM app_presence ORDER BY last_seen DESC LIMIT 25`,
      args: [],
    }),
    db.execute({ sql: `SELECT COUNT(*) as n FROM app_presence WHERE last_seen >= ${ONLINE_WINDOW_SQL}`, args: [] }),
    db.execute({ sql: `SELECT COUNT(*) as n FROM app_presence WHERE last_seen >= ${ONLINE_WINDOW_SQL} AND app_active = 1`, args: [] }),
  ]);

  const pv = Number(pageviews.rows[0].n);
  const vpnN = Number(vpnCount.rows[0].n);
  const vpnPct = pv > 0 ? Math.round((vpnN / pv) * 1000) / 10 : 0;

  res.send(
    renderDashboard({
      days,
      username: req.adminUser.username,
      stats: {
        pageviews: pv,
        uniqueVisitors: Number(uniqueVisitors.rows[0].n),
        downloads: Number(downloads.rows[0].n),
        installs: Number(installs.rows[0].n),
        activity: Number(activity.rows[0].n),
        onlineNow: Number(onlineNow.rows[0].n),
        activeApp: Number(activeApp.rows[0].n),
        vpnPct,
      },
      topCountries: topCountries.rows,
      topPages: topPages.rows,
      topReferrers: topReferrers.rows,
      daily: daily.rows,
      recentDownloads: recentDownloads.rows,
      recentVisitors: recentVisitors.rows,
      recentAppEvents: recentAppEvents.rows,
      recentPresence: recentPresence.rows,
    })
  );
}));

// --------------------------------------------------------------- live presence

adminRouter.get(`${BASE}/presence`, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);
  const [rows, online, active, total, service] = await Promise.all([
    db.execute({
      sql: `SELECT *, CASE WHEN last_seen >= ${ONLINE_WINDOW_SQL} THEN 1 ELSE 0 END as online
            FROM app_presence ORDER BY last_seen DESC LIMIT 500`,
      args: [],
    }),
    db.execute({ sql: `SELECT COUNT(*) as n FROM app_presence WHERE last_seen >= ${ONLINE_WINDOW_SQL}`, args: [] }),
    db.execute({ sql: `SELECT COUNT(*) as n FROM app_presence WHERE last_seen >= ${ONLINE_WINDOW_SQL} AND app_active = 1`, args: [] }),
    db.execute({ sql: "SELECT COUNT(*) as n FROM app_presence", args: [] }),
    db.execute({ sql: `SELECT COUNT(*) as n FROM app_presence WHERE last_seen >= ${ONLINE_WINDOW_SQL} AND service_running = 1`, args: [] }),
  ]);
  res.send(
    renderPresence({
      username: req.adminUser.username,
      rows: rows.rows,
      stats: {
        online: Number(online.rows[0].n),
        active: Number(active.rows[0].n),
        total: Number(total.rows[0].n),
        service: Number(service.rows[0].n),
      },
    })
  );
}));

adminRouter.post(`${BASE}/presence/:installId/delete`, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);
  await db.execute({ sql: "DELETE FROM app_presence WHERE install_id = ?", args: [String(req.params.installId || "")] });
  res.redirect(`${BASE}/presence`);
}));

// --------------------------------------------------------------------- users CRUD

adminRouter.get(`${BASE}/users`, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);
  const q = String(req.query.q || "").trim().slice(0, 100);
  const like = `%${q}%`;
  const result = q
    ? await db.execute({
        sql: `SELECT id, email, name, plan, plan_status, plan_renews_at, credit_balance_cents, auto_renew, referral_code, created_at
              FROM users WHERE email LIKE ? OR name LIKE ? OR id LIKE ?
              ORDER BY created_at DESC LIMIT 200`,
        args: [like, like, like],
      })
    : await db.execute({
        sql: `SELECT id, email, name, plan, plan_status, plan_renews_at, credit_balance_cents, auto_renew, referral_code, created_at
              FROM users ORDER BY created_at DESC LIMIT 200`,
        args: [],
      });
  res.send(
    renderUsersList({
      username: req.adminUser.username,
      users: result.rows,
      q,
      notice: String(req.query.notice || ""),
      error: String(req.query.error || ""),
    })
  );
}));

adminRouter.get(`${BASE}/users/new`, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);
  res.send(
    renderUserForm({
      username: req.adminUser.username,
      user: { plan: "free", plan_status: "active", credit_balance_cents: 0, auto_renew: 0 },
      mode: "create",
    })
  );
}));

adminRouter.post(`${BASE}/users`, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);
  const body = req.body ?? {};
  const email = cleanEmail(body.email);
  const name = String(body.name || "").trim().slice(0, 128) || null;
  const renewal = cleanRenewal(body.plan_renews_at);
  if (!email && !name) {
    return res.status(400).send(
      renderUserForm({
        username: req.adminUser.username,
        user: { plan: planId(body.plan), plan_status: planStatus(body.plan_status), auto_renew: checkbox(body.auto_renew), credit_balance_cents: creditCents(body.credit_balance), plan_renews_at: renewal.value },
        mode: "create",
        error: "Enter an email or a name.",
      })
    );
  }
  if (!validEmail(email)) {
    return res.status(400).send(
      renderUserForm({
        username: req.adminUser.username,
        user: { email, name, plan: planId(body.plan), plan_status: planStatus(body.plan_status), auto_renew: checkbox(body.auto_renew), credit_balance_cents: creditCents(body.credit_balance), plan_renews_at: renewal.value },
        mode: "create",
        error: "Enter a valid email address.",
      })
    );
  }
  if (!renewal.ok) {
    return res.status(400).send(
      renderUserForm({
        username: req.adminUser.username,
        user: { email, name, plan: planId(body.plan), plan_status: planStatus(body.plan_status), auto_renew: checkbox(body.auto_renew), credit_balance_cents: creditCents(body.credit_balance), plan_renews_at: renewal.value },
        mode: "create",
        error: "Plan renews at must be a valid ISO date/time or blank.",
      })
    );
  }
  const id = crypto.randomUUID();
  const code = referralCode();
  try {
    await db.execute({
      sql: `INSERT INTO users (id, email, email_norm, name, plan, plan_status, plan_renews_at,
              credit_balance_cents, auto_renew, referral_code)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        email,
        emailNorm(email),
        name,
        planId(body.plan),
        planStatus(body.plan_status),
        renewal.value,
        creditCents(body.credit_balance),
        checkbox(body.auto_renew),
        code,
      ],
    });
  } catch (err) {
    return res.status(400).send(
      renderUserForm({
        username: req.adminUser.username,
        user: { email, name, plan: planId(body.plan), plan_status: planStatus(body.plan_status), auto_renew: checkbox(body.auto_renew), credit_balance_cents: creditCents(body.credit_balance), plan_renews_at: renewal.value },
        mode: "create",
        error: `Could not create user: ${String(err?.message || err).slice(0, 160)}`,
      })
    );
  }
  res.redirect(`${BASE}/users/${encodeURIComponent(id)}?notice=created`);
}));

adminRouter.get(`${BASE}/users/:id`, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);
  const result = await db.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [String(req.params.id || "")] });
  const user = result.rows[0];
  if (!user) return res.status(404).send(renderUsersList({ username: req.adminUser.username, users: [], q: "", error: "User not found." }));
  res.send(
    renderUserForm({
      username: req.adminUser.username,
      user,
      mode: "edit",
      notice: String(req.query.notice || ""),
    })
  );
}));

adminRouter.post(`${BASE}/users/:id`, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);
  const id = String(req.params.id || "");
  const existing = (await db.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [id] })).rows[0];
  if (!existing) return res.status(404).send(renderUsersList({ username: req.adminUser.username, users: [], q: "", error: "User not found." }));
  const body = req.body ?? {};
  const email = cleanEmail(body.email);
  const name = String(body.name || "").trim().slice(0, 128) || null;
  const renewal = cleanRenewal(body.plan_renews_at);
  const draft = { ...existing, email, name, plan: planId(body.plan), plan_status: planStatus(body.plan_status), plan_renews_at: renewal.value, credit_balance_cents: creditCents(body.credit_balance), auto_renew: checkbox(body.auto_renew) };
  if (!validEmail(email)) {
    return res.status(400).send(renderUserForm({ username: req.adminUser.username, user: draft, mode: "edit", error: "Enter a valid email address." }));
  }
  if (!renewal.ok) {
    return res.status(400).send(renderUserForm({ username: req.adminUser.username, user: draft, mode: "edit", error: "Plan renews at must be a valid ISO date/time or blank." }));
  }
  try {
    await db.execute({
      sql: `UPDATE users SET email = ?, email_norm = ?, name = ?, plan = ?, plan_status = ?,
              plan_renews_at = ?, credit_balance_cents = ?, auto_renew = ?, updated_at = datetime('now')
            WHERE id = ?`,
      args: [
        email,
        emailNorm(email),
        name,
        draft.plan,
        draft.plan_status,
        renewal.value,
        draft.credit_balance_cents,
        draft.auto_renew,
        id,
      ],
    });
  } catch (err) {
    return res.status(400).send(
      renderUserForm({
        username: req.adminUser.username,
        user: draft,
        mode: "edit",
        error: `Could not update user: ${String(err?.message || err).slice(0, 160)}`,
      })
    );
  }
  res.redirect(`${BASE}/users/${encodeURIComponent(id)}?notice=updated`);
}));

adminRouter.post(`${BASE}/users/:id/delete`, asyncHandler(async (req, res) => {
  if (!req.adminUser) return res.redirect(`${BASE}/login`);
  const id = String(req.params.id || "");
  await deleteUserCascade(id);
  res.redirect(`${BASE}/users?notice=deleted`);
}));
