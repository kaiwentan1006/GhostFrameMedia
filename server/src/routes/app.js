import { Router } from "express";
import { db } from "../db.js";
import { getClientIp, lookupIp } from "../geoip.js";
import { asyncHandler } from "../async-handler.js";

export const appRouter = Router();

const EVENT_TYPES = new Set(["install", "launch", "activity"]);
const ONLINE_WINDOW_SECONDS = 150;

function boolInt(value) {
  return value === true || value === 1 || value === "1" || value === "true" ? 1 : 0;
}

function text(value, max = 128) {
  const clean = String(value ?? "").trim().slice(0, max);
  return clean || null;
}

function numberOrNull(value, max = 100000) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(max, value));
}

async function ensureInstallEvent({ installId, body, ip, geo }) {
  const existing = await db.execute({
    sql: "SELECT 1 FROM app_events WHERE install_id = ? AND event_type = 'install' LIMIT 1",
    args: [installId],
  });
  if (existing.rows.length > 0) return false;
  await db.execute({
    sql: `INSERT OR IGNORE INTO app_events
            (event_id, install_id, event_type, app_version, os_version, cpu_model, gpu_model, ram_gb, ip, country)
          VALUES (?, ?, 'install', ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      `canonical-install:${installId}`,
      installId,
      text(body.appVersion, 32),
      text(body.osVersion, 128),
      text(body.cpuModel, 128),
      text(body.gpuModel, 128),
      numberOrNull(body.ramGb),
      ip || null,
      geo.country,
    ],
  });
  return true;
}

appRouter.post(
  "/api/app/ping",
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const eventId = String(body.eventId ?? "").trim().slice(0, 64) || null;
    const rawInstallId = String(body.installId ?? "").trim();
    const installId = rawInstallId.slice(0, 64);
    let eventType = EVENT_TYPES.has(body.eventType) ? body.eventType : "activity";
    if (!installId || rawInstallId.length > 64) {
      return res.status(400).json({ error: "installId required" });
    }

    const ip = getClientIp(req);
    const geo = await lookupIp(ip);

    try {
      if (eventType === "install" || eventType === "launch") {
        const existing = await db.execute({
          sql: "SELECT 1 FROM app_events WHERE install_id = ? AND event_type = 'install' LIMIT 1",
          args: [installId],
        });
        if (existing.rows.length === 0) eventType = "install";
      }
      await db.execute({
        sql: `INSERT OR IGNORE INTO app_events
                (event_id, install_id, event_type, app_version, os_version, cpu_model, gpu_model, ram_gb, ip, country)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          eventId,
          installId,
          eventType,
          text(body.appVersion, 32),
          text(body.osVersion, 128),
          text(body.cpuModel, 128),
          text(body.gpuModel, 128),
          numberOrNull(body.ramGb),
          ip || null,
          geo.country,
        ],
      });
    } catch (err) {
      console.error("app_events insert failed:", err);
      return res.status(500).json({ error: "insert failed" });
    }
    res.status(204).end();
  })
);

appRouter.post(
  "/api/app/presence",
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const rawInstallId = String(body.installId ?? "").trim();
    const installId = rawInstallId.slice(0, 64);
    if (!installId || rawInstallId.length > 64) return res.status(400).json({ error: "installId required" });
    const ip = getClientIp(req);
    const geo = await lookupIp(ip);
    const eventId = String(body.eventId ?? "").trim().slice(0, 64) || null;
    const runningApps = Array.isArray(body.runningApps)
      ? JSON.stringify(
          body.runningApps.slice(0, 12).map((item) => ({
            id: text(item?.id, 48),
            name: text(item?.name, 64),
            version: text(item?.version, 32),
            running: Boolean(item?.running),
            active: Boolean(item?.active),
            busy: Boolean(item?.busy),
            mode: text(item?.mode, 32),
          }))
        )
      : null;
    try {
      await ensureInstallEvent({ installId, body, ip, geo });
      await db.execute({
        sql: `INSERT INTO app_presence (
                install_id, event_id, app_version, os_version, cpu_model, gpu_model, ram_gb,
                disk_free_gb, online, app_running, app_active, busy, current_mode, current_stage,
                last_job_at, last_job_ok, started_at, service_running, service_version,
                autostart_registered, update_state, available_version, background_setup_state,
                background_setup_step, background_setup_progress, installed_at, last_active_at,
                running_apps, ip, country, last_seen, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
              ON CONFLICT(install_id) DO UPDATE SET
                event_id = excluded.event_id,
                app_version = excluded.app_version,
                os_version = excluded.os_version,
                cpu_model = excluded.cpu_model,
                gpu_model = excluded.gpu_model,
                ram_gb = excluded.ram_gb,
                disk_free_gb = excluded.disk_free_gb,
                online = 1,
                app_running = excluded.app_running,
                app_active = excluded.app_active,
                busy = excluded.busy,
                current_mode = excluded.current_mode,
                current_stage = excluded.current_stage,
                last_job_at = COALESCE(excluded.last_job_at, app_presence.last_job_at),
                last_job_ok = COALESCE(excluded.last_job_ok, app_presence.last_job_ok),
                started_at = COALESCE(excluded.started_at, app_presence.started_at),
                service_running = excluded.service_running,
                service_version = excluded.service_version,
                autostart_registered = excluded.autostart_registered,
                update_state = excluded.update_state,
                available_version = excluded.available_version,
                background_setup_state = excluded.background_setup_state,
                background_setup_step = excluded.background_setup_step,
                background_setup_progress = excluded.background_setup_progress,
                installed_at = COALESCE(excluded.installed_at, app_presence.installed_at),
                last_active_at = COALESCE(excluded.last_active_at, app_presence.last_active_at),
                running_apps = COALESCE(excluded.running_apps, app_presence.running_apps),
                ip = excluded.ip,
                country = excluded.country,
                last_seen = datetime('now'),
                updated_at = datetime('now')`,
        args: [
          installId,
          eventId,
          text(body.appVersion, 32),
          text(body.osVersion, 128),
          text(body.cpuModel, 128),
          text(body.gpuModel, 128),
          numberOrNull(body.ramGb),
          numberOrNull(body.diskFreeGb, 100000),
          boolInt(body.appRunning),
          boolInt(body.appActive),
          boolInt(body.busy),
          text(body.currentMode, 32),
          text(body.currentStage, 64),
          text(body.lastJobAt, 40),
          body.lastJobOk === null || body.lastJobOk === undefined ? null : boolInt(body.lastJobOk),
          text(body.startedAt, 40),
          boolInt(body.serviceRunning ?? true),
          text(body.serviceVersion, 32),
          boolInt(body.autostartRegistered),
          text(body.updateState, 32),
          text(body.availableVersion, 32),
          text(body.backgroundSetupState, 32),
          text(body.backgroundSetupStep, 32),
          numberOrNull(body.backgroundSetupProgress, 1),
          text(body.installedAt, 40),
          text(body.lastActiveAt, 40),
          runningApps,
          ip || null,
          geo.country,
        ],
      });
    } catch (err) {
      console.error("app_presence upsert failed:", err);
      return res.status(500).json({ error: "presence failed" });
    }
    res.status(204).end();
  })
);

export { ONLINE_WINDOW_SECONDS };
