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
`;

const INDEXES = `
CREATE INDEX IF NOT EXISTS idx_visitors_created_at ON visitors(created_at);
CREATE INDEX IF NOT EXISTS idx_downloads_created_at ON downloads(created_at);
CREATE INDEX IF NOT EXISTS idx_app_events_install_id ON app_events(install_id);
CREATE INDEX IF NOT EXISTS idx_app_events_created_at ON app_events(created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_visitors_event_id ON visitors(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_downloads_event_id ON downloads(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_app_events_event_id ON app_events(event_id);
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

export async function initSchema() {
  await runStatements(TABLES);
  // Existing databases created before event_id need the column before the
  // unique indexes can be created.
  await ensureColumn("visitors", "event_id", "TEXT");
  await ensureColumn("downloads", "event_id", "TEXT");
  await ensureColumn("app_events", "event_id", "TEXT");
  await runStatements(INDEXES);
}

export async function hasAnyAdmin() {
  const result = await db.execute("SELECT COUNT(*) as n FROM admin_users");
  return Number(result.rows[0].n) > 0;
}
