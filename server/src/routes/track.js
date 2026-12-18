import { Router } from "express";
import { db } from "../db.js";
import { getClientIp, lookupIp } from "../geoip.js";
import { asyncHandler } from "../async-handler.js";

export const trackRouter = Router();

trackRouter.post(
  "/api/track",
  asyncHandler(async (req, res) => {
    const { eventId, visitorId, path, referrer } = req.body ?? {};
    const ip = getClientIp(req);
    const geo = await lookupIp(ip);
    try {
      await db.execute({
        sql: `INSERT OR IGNORE INTO visitors
                (event_id, visitor_id, ip, country, region, city, isp, is_proxy, path, referrer, user_agent)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          String(eventId ?? "").trim().slice(0, 64) || null,
          String(visitorId ?? "").slice(0, 64) || null,
          ip || null,
          geo.country,
          geo.region,
          geo.city,
          geo.isp,
          geo.isProxy ? 1 : 0,
          String(path ?? "").slice(0, 512) || null,
          String(referrer ?? "").slice(0, 512) || null,
          String(req.headers["user-agent"] ?? "").slice(0, 512) || null,
        ],
      });
    } catch (err) {
      console.error("track insert failed:", err);
    }
    res.status(204).end();
  })
);

trackRouter.post(
  "/api/download",
  asyncHandler(async (req, res) => {
    const { eventId, visitorId } = req.body ?? {};
    const ip = getClientIp(req);
    const geo = await lookupIp(ip);
    try {
      await db.execute({
        sql: "INSERT OR IGNORE INTO downloads (event_id, visitor_id, ip, country) VALUES (?, ?, ?, ?)",
        args: [
          String(eventId ?? "").trim().slice(0, 64) || null,
          String(visitorId ?? "").slice(0, 64) || null,
          ip || null,
          geo.country,
        ],
      });
    } catch (err) {
      console.error("download insert failed:", err);
    }
    res.status(204).end();
  })
);
