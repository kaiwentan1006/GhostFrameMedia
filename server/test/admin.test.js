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

test("install and presence APIs reject whitespace-only install ids", async () => {
  assert.equal((await postJson("/api/app/ping", { installId: "   ", eventType: "launch" })).status, 400);
  assert.equal((await postJson("/api/app/presence", { installId: "   " })).status, 400);
  assert.equal((await postJson("/api/app/ping", { installId: "x".repeat(65), eventType: "launch" })).status, 400);
  assert.equal((await postJson("/api/app/presence", { installId: "x".repeat(65) })).status, 400);
});

test("admin CRUD validates emails and renewals and handles duplicate emails without 500", async () => {
  let res = await postForm("/ghostframemedia-admin/users", {
    email: "first@example.com",
    name: "First",
    plan: "free",
    plan_status: "active",
    credit_balance: "0",
  });
  assert.equal(res.status, 302);
  const firstId = (res.headers.get("location") || "").split("/users/")[1].split("?")[0];
  res = await postForm("/ghostframemedia-admin/users", {
    email: "second@example.com",
    name: "Second",
    plan: "free",
    plan_status: "active",
    credit_balance: "0",
  });
  assert.equal(res.status, 302);
  const secondId = (res.headers.get("location") || "").split("/users/")[1].split("?")[0];

  res = await postForm(`/ghostframemedia-admin/users/${secondId}`, {
    email: "first@example.com",
    name: "Second",
    plan: "free",
    plan_status: "active",
    credit_balance: "0",
  });
  assert.equal(res.status, 400);
  assert.match(await res.text(), /Could not update user/i);
  const second = (await db.execute({ sql: "SELECT email FROM users WHERE id = ?", args: [secondId] })).rows[0];
  assert.equal(second.email, "second@example.com");

  res = await postForm("/ghostframemedia-admin/users", {
    email: "not-an-email",
    name: "Bad",
    plan: "free",
    plan_status: "active",
  });
  assert.equal(res.status, 400);
  res = await postForm("/ghostframemedia-admin/users", {
    email: "valid@example.com",
    name: "Bad Renewal",
    plan: "premium",
    plan_status: "active",
    plan_renews_at: "not-a-date",
  });
  assert.equal(res.status, 400);
  assert.ok(firstId && secondId);
});

test("admin deleting a user cleans up all related account rows", async () => {
  let res = await postForm("/ghostframemedia-admin/users", {
    email: "cascade@example.com",
    name: "Cascade",
    plan: "max",
    plan_status: "active",
    credit_balance: "5.00",
  });
  assert.equal(res.status, 302);
  const userId = (res.headers.get("location") || "").split("/users/")[1].split("?")[0];
  const statement = (sql, args) => db.execute({ sql, args });
  await statement(
    "INSERT INTO oauth_accounts (provider, provider_user_id, user_id) VALUES ('google', ?, ?)",
    ["cascade-sub", userId]
  );
  await statement(
    "INSERT INTO login_codes (code_hash, user_id, expires_at) VALUES ('cascade-code', ?, '2099-01-01T00:00:00.000Z')",
    [userId]
  );
  await statement(
    "INSERT INTO device_requests (code, device_hash, components, status, user_id, expires_at) VALUES ('CASCADE1', ?, '[]', 'approved', ?, '2099-01-01T00:00:00.000Z')",
    ["b".repeat(64), userId]
  );
  await statement(
    "INSERT INTO device_bindings (device_hash, user_id) VALUES (?, ?)",
    ["c".repeat(64), userId]
  );
  await statement(
    "INSERT INTO usage_counters (user_id, month_key, day_key, month_count, day_count) VALUES (?, '2099-01', '2099-01-01', 1, 1)",
    [userId]
  );
  await statement(
    "INSERT INTO credit_ledger (id, user_id, entry_type, amount_cents, balance_after_cents, reference_type, reference_id) VALUES ('ledger-cascade', ?, 'crypto_topup', 500, 500, 'test', 'ledger-ref')",
    [userId]
  );
  await statement(
    "INSERT INTO crypto_topups (id, user_id, amount_cents, pay_currency, status) VALUES ('topup-cascade', ?, 1000, 'btc', 'pending')",
    [userId]
  );
  await statement(
    "INSERT INTO referrals (id, referrer_user_id, invitee_user_id, status) VALUES ('ref-cascade', ?, 'other-user', 'pending')",
    [userId]
  );
  await statement(
    "INSERT INTO referral_rewards (id, user_id, referral_id, status) VALUES ('reward-cascade', ?, 'ref-cascade', 'available')",
    ["other-user"]
  );
  await statement(
    "INSERT INTO teams (id, owner_user_id, name) VALUES ('team-cascade', ?, 'Cascade team')",
    [userId]
  );
  await statement(
    "INSERT INTO team_members (team_id, user_id, role) VALUES ('team-cascade', ?, 'owner')",
    [userId]
  );
  await statement(
    "INSERT INTO team_invites (token_hash, team_id, email_norm, created_by, expires_at) VALUES ('invite-cascade', 'team-cascade', 'x@example.com', ?, '2099-01-01T00:00:00.000Z')",
    [userId]
  );

  res = await postForm(`/ghostframemedia-admin/users/${userId}/delete`, {});
  assert.equal(res.status, 302);
  const tables = [
    ["users", "id"],
    ["oauth_accounts", "user_id"],
    ["login_codes", "user_id"],
    ["device_requests", "user_id"],
    ["device_bindings", "user_id"],
    ["usage_counters", "user_id"],
    ["credit_ledger", "user_id"],
    ["crypto_topups", "user_id"],
    ["referrals", "referrer_user_id"],
    ["referrals", "invitee_user_id"],
    ["referral_rewards", "referral_id"],
    ["teams", "owner_user_id"],
    ["team_members", "user_id"],
    ["team_invites", "created_by"],
  ];
  for (const [table, column] of tables) {
    const row = (
      await statement(`SELECT COUNT(*) as n FROM ${table} WHERE ${column} = ?`, [userId])
    ).rows[0];
    assert.equal(Number(row.n), 0, `${table}.${column} left orphan rows`);
  }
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
