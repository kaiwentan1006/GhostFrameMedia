import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL ?? "file:local.db";
const authToken = process.env.TURSO_AUTH_TOKEN;

export const db = createClient(
  authToken ? { url, authToken } : { url }
);

const TABLES = `
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS visitors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT,
  visitor_id TEXT,
  ip TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  isp TEXT,
  is_proxy INTEGER NOT NULL DEFAULT 0,
  path TEXT,
  referrer TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS downloads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT,
  visitor_id TEXT,
  ip TEXT,
  country TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT,
  install_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  app_version TEXT,
  os_version TEXT,
  cpu_model TEXT,
  gpu_model TEXT,
  ram_gb REAL,
  ip TEXT,
  country TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_presence (
  install_id TEXT PRIMARY KEY,
  event_id TEXT,
  app_version TEXT,
  os_version TEXT,
  cpu_model TEXT,
  gpu_model TEXT,
  ram_gb REAL,
  disk_free_gb REAL,
  online INTEGER NOT NULL DEFAULT 1,
  app_running INTEGER NOT NULL DEFAULT 0,
  app_active INTEGER NOT NULL DEFAULT 0,
  busy INTEGER NOT NULL DEFAULT 0,
  current_mode TEXT,
  current_stage TEXT,
  last_job_at TEXT,
  last_job_ok INTEGER,
  started_at TEXT,
  service_running INTEGER NOT NULL DEFAULT 1,
  service_version TEXT,
  autostart_registered INTEGER NOT NULL DEFAULT 0,
  update_state TEXT,
  available_version TEXT,
  background_setup_state TEXT,
  background_setup_step TEXT,
  background_setup_progress REAL,
  installed_at TEXT,
  last_active_at TEXT,
  running_apps TEXT,
  ip TEXT,
  country TEXT,
  first_seen TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- GhostFrame accounts (the website + desktop app share these tables).
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT,
  email_norm TEXT,
  name TEXT,
  avatar_url TEXT,
  plan TEXT NOT NULL DEFAULT 'free',
  plan_status TEXT NOT NULL DEFAULT 'active',
  plan_renews_at TEXT,
  credit_balance_cents INTEGER NOT NULL DEFAULT 0,
  auto_renew INTEGER NOT NULL DEFAULT 0,
  referral_code TEXT UNIQUE NOT NULL,
  referred_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS oauth_accounts (
  provider TEXT NOT NULL,
  provider_user_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  email_norm TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  flow TEXT NOT NULL DEFAULT 'web',
  device_code TEXT,
  device_hash TEXT,
  ref_code TEXT,
  code_verifier TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS account_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'web',
  device_hash TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS login_codes (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS device_requests (
  code TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL,
  components TEXT NOT NULL,
  app_version TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  user_id TEXT,
  expires_at TEXT NOT NULL,
  approved_at TEXT,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS device_bindings (
  device_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS usage_counters (
  user_id TEXT PRIMARY KEY,
  month_key TEXT NOT NULL,
  day_key TEXT NOT NULL,
  month_count INTEGER NOT NULL DEFAULT 0,
  day_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  referrer_user_id TEXT NOT NULL,
  invitee_user_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS referral_rewards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  referral_id TEXT NOT NULL,
  percent INTEGER NOT NULL DEFAULT 50,
  status TEXT NOT NULL DEFAULT 'available',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  applied_at TEXT
);

CREATE TABLE IF NOT EXISTS crypto_topups (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  pay_currency TEXT NOT NULL,
  provider_invoice_id TEXT,
  provider_payment_id TEXT,
  invoice_url TEXT,
  status TEXT NOT NULL DEFAULT 'creating',
  provider_payment_status TEXT,
  last_reconciled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT
);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  entry_type TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  balance_after_cents INTEGER NOT NULL,
  reference_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(reference_type, reference_id)
);

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  seat_limit INTEGER NOT NULL DEFAULT 5,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS team_members (
  team_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (team_id, user_id)
);

CREATE TABLE IF NOT EXISTS team_invites (
  token_hash TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  email_norm TEXT,
  created_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  accepted_at TEXT
);
`;

const INDEXES = `
CREATE INDEX IF NOT EXISTS idx_visitors_created_at ON visitors(created_at);
CREATE INDEX IF NOT EXISTS idx_downloads_created_at ON downloads(created_at);
CREATE INDEX IF NOT EXISTS idx_app_events_install_id ON app_events(install_id);
CREATE INDEX IF NOT EXISTS idx_app_events_created_at ON app_events(created_at);
CREATE INDEX IF NOT EXISTS idx_app_events_install_type ON app_events(install_id, event_type);
CREATE INDEX IF NOT EXISTS idx_app_presence_last_seen ON app_presence(last_seen);
CREATE INDEX IF NOT EXISTS idx_app_presence_active ON app_presence(last_seen, app_active);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_visitors_event_id ON visitors(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_downloads_event_id ON downloads(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_app_events_event_id ON app_events(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_norm ON users(email_norm) WHERE email_norm IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_oauth_accounts_user ON oauth_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_account_sessions_user ON account_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_account_sessions_expires ON account_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_device_requests_device ON device_requests(device_hash);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_user_id);
CREATE INDEX IF NOT EXISTS idx_referral_rewards_user ON referral_rewards(user_id, status);
CREATE INDEX IF NOT EXISTS idx_crypto_topups_user_created ON crypto_topups(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_crypto_topups_status ON crypto_topups(status, updated_at);
CREATE INDEX IF NOT EXISTS idx_crypto_topups_reconcile ON crypto_topups(status, last_reconciled_at, created_at);
CREATE INDEX IF NOT EXISTS idx_credit_ledger_user_created ON credit_ledger(user_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id) WHERE role = 'member';
CREATE INDEX IF NOT EXISTS idx_team_invites_team ON team_invites(team_id, status);
`;

async function runStatements(sql) {
  const statements = sql.split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const statement of statements) {
    await db.execute(statement);
  }
}

async function ensureColumn(table, column, definition) {
  const info = await db.execute(`PRAGMA table_info(${table})`);
  const exists = info.rows.some((row) => row.name === column);
  if (!exists) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function removeObsoleteBillingFields() {
  const indexes = await db.execute(
    "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'users' AND sql IS NOT NULL"
  );
  for (const index of indexes.rows) {
    if (/(?:_customer_id|_subscription_id)\b/i.test(String(index.sql || ""))) {
      const name = String(index.name).replaceAll('"', '""');
      await db.execute(`DROP INDEX IF EXISTS "${name}"`);
    }
  }
  const columns = await db.execute("PRAGMA table_info(users)");
  for (const column of columns.rows) {
    if (/(?:_customer_id|_subscription_id)$/i.test(String(column.name || ""))) {
      const name = String(column.name).replaceAll('"', '""');
      await db.execute(`ALTER TABLE users DROP COLUMN "${name}"`);
    }
  }
}

export async function initSchema() {
  await runStatements(TABLES);
  // Existing databases created before event_id need the column before the
  // unique indexes can be created.
  await ensureColumn("visitors", "event_id", "TEXT");
  await ensureColumn("downloads", "event_id", "TEXT");
  await ensureColumn("app_events", "event_id", "TEXT");
  await removeObsoleteBillingFields();
  await ensureColumn("users", "credit_balance_cents", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("users", "auto_renew", "INTEGER NOT NULL DEFAULT 0");
  await ensureColumn("crypto_topups", "provider_payment_id", "TEXT");
  await ensureColumn("crypto_topups", "last_reconciled_at", "TEXT");
  await runStatements(INDEXES);
}

export async function hasAnyAdmin() {
  const result = await db.execute("SELECT COUNT(*) as n FROM admin_users");
  return Number(result.rows[0].n) > 0;
}
