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
import { asyncHandler } from "../async-handler.js";

export const adminRouter = Router();
const BASE = "/ghostframemedia-admin";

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
  ] = await Promise.all([
    db.execute({ sql: "SELECT COUNT(*) as n FROM visitors WHERE created_at >= datetime('now', ?)", args: [since] }),
    db.execute({ sql: "SELECT COUNT(DISTINCT visitor_id) as n FROM visitors WHERE created_at >= datetime('now', ?)", args: [since] }),
    db.execute({ sql: "SELECT COUNT(*) as n FROM downloads WHERE created_at >= datetime('now', ?)", args: [since] }),
    db.execute({ sql: "SELECT COUNT(DISTINCT install_id) as n FROM app_events WHERE event_type = 'install' AND created_at >= datetime('now', ?)", args: [since] }),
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
        vpnPct,
      },
      topCountries: topCountries.rows,
      topPages: topPages.rows,
      topReferrers: topReferrers.rows,
      daily: daily.rows,
      recentDownloads: recentDownloads.rows,
      recentVisitors: recentVisitors.rows,
      recentAppEvents: recentAppEvents.rows,
    })
  );
}));
