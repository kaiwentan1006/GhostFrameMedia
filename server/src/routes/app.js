import { Router } from "express";
import { db } from "../db.js";
import { getClientIp, lookupIp } from "../geoip.js";
import { asyncHandler } from "../async-handler.js";

export const appRouter = Router();

const EVENT_TYPES = new Set(["install", "launch", "activity"]);

appRouter.post(
  "/api/app/ping",
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const eventId = String(body.eventId ?? "").trim().slice(0, 64) || null;
    const installId = String(body.installId ?? "").slice(0, 64);
    const eventType = EVENT_TYPES.has(body.eventType) ? body.eventType : "activity";
    if (!installId) {
      return res.status(400).json({ error: "installId required" });
    }

    const ip = getClientIp(req);
    const geo = await lookupIp(ip);

    try {
      await db.execute({
        sql: `INSERT OR IGNORE INTO app_events
                (event_id, install_id, event_type, app_version, os_version, cpu_model, gpu_model, ram_gb, ip, country)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          eventId,
          installId,
          eventType,
          String(body.appVersion ?? "").slice(0, 32) || null,
          String(body.osVersion ?? "").slice(0, 128) || null,
          String(body.cpuModel ?? "").slice(0, 128) || null,
          String(body.gpuModel ?? "").slice(0, 128) || null,
          typeof body.ramGb === "number" && Number.isFinite(body.ramGb) ? body.ramGb : null,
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
