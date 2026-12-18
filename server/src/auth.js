import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export async function createAdminUser(username, password) {
  const passwordHash = await hashPassword(password);
  await db.execute({
    sql: "INSERT INTO admin_users (username, password_hash) VALUES (?, ?)",
    args: [username, passwordHash],
  });
}

export async function findAdminByUsername(username) {
  const result = await db.execute({
    sql: "SELECT id, username, password_hash FROM admin_users WHERE username = ?",
    args: [username],
  });
  return result.rows[0] ?? null;
}

export async function createSession(userId) {
  const id = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await db.execute({
    sql: "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
    args: [id, userId, expiresAt],
  });
  return { id, expiresAt };
}

export async function getSessionUser(sessionId) {
  if (!sessionId) return null;
  const result = await db.execute({
    sql: `SELECT s.user_id as userId, s.expires_at as expiresAt, u.username as username
          FROM sessions s JOIN admin_users u ON u.id = s.user_id
          WHERE s.id = ?`,
    args: [sessionId],
  });
  const row = result.rows[0];
  if (!row) return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    await deleteSession(sessionId);
    return null;
  }
  return { id: row.userId, username: row.username };
}

export async function deleteSession(sessionId) {
  await db.execute({
    sql: "DELETE FROM sessions WHERE id = ?",
    args: [sessionId],
  });
}
