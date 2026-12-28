/** Express app factory for the GhostFrame API (telemetry, admin, accounts). */

import express from "express";
import cookieParser from "cookie-parser";
import { db } from "./db.js";
import { attachAdminUser } from "./middleware/session.js";
import { trackRouter } from "./routes/track.js";
import { appRouter } from "./routes/app.js";
import { adminRouter } from "./routes/admin.js";
import { accountRouter } from "./routes/account.js";
import { asyncHandler } from "./async-handler.js";
import { defaultOAuth } from "./oauth.js";
import { AccountError } from "./accounts.js";

export function createApp({ oauth = defaultOAuth, enableAdmin = true } = {}) {
  const app = express();
  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGIN || "https://www.ghostframe.media")
      .split(",")
      .map((value) => value.trim().replace(/\/$/, ""))
      .filter(Boolean)
  );

  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") return res.status(204).end();
    next();
  });

  app.use("/api/billing/crypto/ipn", express.raw({ type: "application/json", limit: "16kb" }));
  app.use(express.json({ limit: "16kb", type: ["application/json", "text/plain"] }));
  app.use(express.urlencoded({ extended: false, limit: "16kb" }));
  app.use(cookieParser());

  function rateLimit(max, windowMs) {
    const attempts = new Map();
    let lastPrune = Date.now();
    return (req, res, next) => {
      const key = req.ip;
      const now = Date.now();
      if (now - lastPrune > 60_000 || attempts.size > 5000) {
        lastPrune = now;
        for (const [attemptKey, attempt] of attempts) {
          if (attempt.resetAt < now) attempts.delete(attemptKey);
        }
        if (attempts.size > 10_000) attempts.clear();
      }
      const entry = attempts.get(key) ?? { count: 0, resetAt: now + windowMs };
      if (now > entry.resetAt) {
        entry.count = 0;
        entry.resetAt = now + windowMs;
      }
      entry.count += 1;
      attempts.set(key, entry);
      if (entry.count > max) {
        return res.status(429).json({ error: "rate_limited", message: "Too many attempts. Try again in a minute." });
      }
      next();
    };
  }

  app.use("/ghostframemedia-admin/login", rateLimit(10, 60_000));
  app.use("/ghostframemedia-admin/setup", rateLimit(10, 60_000));
  app.use("/api/auth/start", rateLimit(60, 60_000));
  app.use("/api/auth/callback", rateLimit(60, 60_000));
  app.use("/api/account/device", rateLimit(90, 60_000));
  app.use("/api/app", rateLimit(180, 60_000));
  app.use("/api/track", rateLimit(180, 60_000));
  app.use("/api/download", rateLimit(90, 60_000));
  app.post("/api/billing/topups", rateLimit(10, 60_000));
  app.post("/api/billing/topups/:topupId/reconcile", rateLimit(6, 60_000));

  app.use(asyncHandler(attachAdminUser));
  app.use(trackRouter);
  app.use(appRouter);
  app.use(accountRouter({ oauth }));
  if (enableAdmin) app.use(adminRouter);

  app.get("/", (_req, res) => res.redirect("/ghostframemedia-admin"));
  app.get("/healthz", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send("ok");
  });
  app.get(
    "/readyz",
    asyncHandler(async (_req, res) => {
      res.setHeader("Cache-Control", "no-store");
      try {
        await db.execute("SELECT 1");
        res.status(200).send("ok");
      } catch (err) {
        console.error("readyz failed:", err);
        res.status(503).send("unavailable");
      }
    })
  );

  app.use((err, _req, res, _next) => {
    if (res.headersSent) return;
    if (err instanceof AccountError) {
      return res.status(err.status).json({ error: err.code, message: err.message, ...err.details });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "payload_too_large", message: "Request body is too large." });
    }
    console.error("request error:", err);
    res.status(500).json({ error: "server_error", message: "Something went wrong." });
  });

  return app;
}
