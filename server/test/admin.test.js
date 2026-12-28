/**
 * Backend tests for reliable install counting, presence heartbeats, and admin
 * CRUD. Runs against a throwaway SQLite database.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "gf-admin-test-"));
process.env.TURSO_DATABASE_URL = `file:${join(dir, "test.db")}`;
process.env.TURSO_AUTH_TOKEN = "";
process.env.SITE_URL = "https://site.test";
process.env.PUBLIC_API_URL = "https://api.test";
process.env.ALLOWED_ORIGIN = "https://site.test";
process.env.NODE_ENV = "test";

const { db, initSchema } = await import("../src/db.js");
const { createAdminUser, createSession } = await import("../src/auth.js");
const { createApp } = await import("../src/app.js");

await initSchema();
await createAdminUser("admin", "super-secret-password");
const session = await createSession(1);
const adminCookie = `gf_admin_session=${session.id}`;

const app = createApp({ enableAdmin: true });
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

async function postJson(path, body) {
  return fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function getAdmin(path, cookie = adminCookie) {
  return fetch(`${base}${path}`, { headers: cookie ? { Cookie: cookie } : {}, redirect: "manual" });
}

async function postForm(path, fields, cookie = adminCookie) {
  const body = new URLSearchParams(fields).toString();
  return fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", ...(cookie ? { Cookie: cookie } : {}) },
    body,
    redirect: "manual",
  });
}

test("first launch is canonicalized as an install and counted once per install id", async () => {
  const installId = "test-install-001";
  let res = await postJson("/api/app/ping", {
    installId,
    eventType: "launch",
    eventId: "evt-1",
    appVersion: "0.6.2",
  });
  assert.equal(res.status, 204);
  res = await postJson("/api/app/ping", {
    installId,
    eventType: "launch",
    eventId: "evt-2",
    appVersion: "0.6.2",
  });
  assert.equal(res.status, 204);
  const rows = await db.execute({
    sql: "SELECT event_type FROM app_events WHERE install_id = ? ORDER BY id",
    args: [installId],
  });
  assert.deepEqual(
    rows.rows.map((r) => r.event_type),
    ["install", "launch"]
  );
  const dashboard = await getAdmin("/ghostframemedia-admin");
  assert.equal(dashboard.status, 200);
  const html = await dashboard.text();
  assert.match(html, /Installs/);
  assert.match(html, />1</);
});

test("presence heartbeat upserts state, creates install, and appears in admin live page", async () => {
  const installId = "test-presence-001";
  let res = await postJson("/api/app/presence", {
    installId,
    appVersion: "0.6.2",
    osVersion: "Windows 11",
    cpuModel: "Test CPU",
    gpuModel: "Test GPU",
    ramGb: 32,
    appRunning: true,
    appActive: true,
    busy: false,
    currentMode: "gpu_slow",
    updateState: "idle",
    serviceRunning: true,
    autostartRegistered: true,
    runningApps: [{ id: "ghostframe", name: "GhostFrame", version: "0.6.2", running: true, active: true }],
  });
  assert.equal(res.status, 204);
  res = await postJson("/api/app/presence", {
    installId,
    appVersion: "0.6.2",
    appRunning: true,
    appActive: false,
    busy: true,
    currentMode: "cpu_slow",
  });
  assert.equal(res.status, 204);
  const row = (
    await db.execute({ sql: "SELECT * FROM app_presence WHERE install_id = ?", args: [installId] })
  ).rows[0];
  assert.equal(row.app_running, 1);
  assert.equal(row.app_active, 0);
  assert.equal(row.busy, 1);
  assert.equal(row.current_mode, "cpu_slow");
  assert.ok(row.running_apps.includes("ghostframe"));
  const installs = await db.execute({
    sql: "SELECT COUNT(*) as n FROM app_events WHERE install_id = ? AND event_type = 'install'",
    args: [installId],
  });
  assert.equal(Number(installs.rows[0].n), 1);
  const live = await getAdmin("/ghostframemedia-admin/presence");
  assert.equal(live.status, 200);
  const html = await live.text();
  assert.match(html, /Presence/);
  assert.match(html, /test-presence-001/);
});

test("admin pages require login", async () => {
  const res = await getAdmin("/ghostframemedia-admin/users", "");
  assert.equal(res.status, 302);
  assert.match(res.headers.get("location") || "", /login/);
});

test("admin can create, read, update, and delete users", async () => {
  let res = await postForm("/ghostframemedia-admin/users", {
    email: "crud@example.com",
    name: "CRUD User",
    plan: "premium",
    plan_status: "active",
    credit_balance: "14.99",
    auto_renew: "1",
  });
  assert.equal(res.status, 302);
  const location = res.headers.get("location") || "";
  match: {
    assert.match(location, /\/ghostframemedia-admin\/users\/.+\?notice=created/);
  }
  const userId = location.split("/users/")[1].split("?")[0];
  let row = (await db.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [userId] })).rows[0];
  assert.equal(row.email, "crud@example.com");
  assert.equal(row.plan, "premium");
  assert.equal(row.credit_balance_cents, 1499);
  assert.equal(row.auto_renew, 1);

  const list = await getAdmin("/ghostframemedia-admin/users?q=crud");
  assert.equal(list.status, 200);
  assert.match(await list.text(), /crud@example\.com/);

  const edit = await getAdmin(`/ghostframemedia-admin/users/${userId}`);
  assert.equal(edit.status, 200);
  assert.match(await edit.text(), /Edit user/);

  res = await postForm(`/ghostframemedia-admin/users/${userId}`, {
    email: "crud2@example.com",
    name: "CRUD Updated",
    plan: "max",
    plan_status: "active",
    credit_balance: "99.50",
  });
  assert.equal(res.status, 302);
  row = (await db.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [userId] })).rows[0];
  assert.equal(row.email, "crud2@example.com");
  assert.equal(row.plan, "max");
  assert.equal(row.credit_balance_cents, 9950);
  assert.equal(row.auto_renew, 0);

  // Add a related session and confirm delete cleans it up too.
  await db.execute({
    sql: "INSERT INTO account_sessions (token_hash, user_id, kind, expires_at) VALUES (?, ?, 'web', '2099-01-01T00:00:00.000Z')",
    args: ["token-1", userId],
  });
  res = await postForm(`/ghostframemedia-admin/users/${userId}/delete`, {});
  assert.equal(res.status, 302);
  row = (await db.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [userId] })).rows[0];
  assert.equal(row, undefined);
  const sessions = await db.execute({
    sql: "SELECT COUNT(*) as n FROM account_sessions WHERE user_id = ?",
    args: [userId],
  });
  assert.equal(Number(sessions.rows[0].n), 0);
});

test("admin can delete a presence record", async () => {
  await postJson("/api/app/presence", { installId: "delete-me", appVersion: "0.6.2" });
  const res = await postForm("/ghostframemedia-admin/presence/delete-me/delete", {});
  assert.equal(res.status, 302);
  const row = (
    await db.execute({ sql: "SELECT * FROM app_presence WHERE install_id = ?", args: ["delete-me"] })
  ).rows[0];
  assert.equal(row, undefined);
});

test("every db.execute object statement passes args (Turso HTTP client requirement)", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
  const failures = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".js")) {
        const text = readFileSync(full, "utf8");
        let pos = 0;
        while ((pos = text.indexOf("db.execute({", pos)) !== -1) {
          let depth = 1;
          let i = pos + "db.execute(".length + 1;
          while (i < text.length && depth > 0) {
            if (text[i] === "{") depth += 1;
            else if (text[i] === "}") depth -= 1;
            i += 1;
          }
          const block = text.slice(pos, i);
          if (!/\bargs\b/.test(block)) {
            const line = text.slice(0, pos).split("\n").length;
            failures.push(`${full}:${line}`);
          }
          pos = i;
        }
      }
    }
  };
  walk(root);
  assert.deepEqual(failures, []);
});
