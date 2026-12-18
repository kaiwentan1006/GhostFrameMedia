import { getSessionUser } from "../auth.js";

const COOKIE_NAME = "gf_admin_session";

export async function attachAdminUser(req, _res, next) {
  const sessionId = req.cookies?.[COOKIE_NAME];
  req.adminUser = sessionId ? await getSessionUser(sessionId) : null;
  req.sessionId = sessionId ?? null;
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.adminUser) {
    return res.redirect("/ghostframemedia-admin/login");
  }
  next();
}

export function setSessionCookie(res, sessionId, expiresAt) {
  res.cookie(COOKIE_NAME, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME);
}

export { COOKIE_NAME };
