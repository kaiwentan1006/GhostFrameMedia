import "./env.js";
import express from "express";
import cookieParser from "cookie-parser";
import { db, initSchema } from "./db.js";
import { attachAdminUser } from "./middleware/session.js";
import { trackRouter } from "./routes/track.js";
import { appRouter } from "./routes/app.js";
import { adminRouter } from "./routes/admin.js";
import { asyncHandler } from "./async-handler.js";

// A DB hiccup or bug in one request must never take the whole process (and
// every other visitor's tracking/admin access) down with it.
process.on("unhandledRejection", (err) => {
  console.error("unhandledRejection:", err);
});
process.on("uncaughtException", (err) => {
  console.error("uncaughtException:", err);
});

const app = express();
const PORT_VALUE = Number.parseInt(process.env.PORT ?? "", 10);
const PORT = Number.isFinite(PORT_VALUE) && PORT_VALUE > 0 ? PORT_VALUE : 8787;
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGIN || "https://www.ghostframe.media")
    .split(",")
    .map((value) => value.trim().replace(/\/$/, ""))
    .filter(Boolean)
);

app.set("trust proxy", 1);
// sendBeacon uses text/plain for simple (preflight-free) CORS requests; the
// browser beacon sends JSON text, so parse text/plain bodies as JSON too.
app.use(express.json({ limit: "16kb", type: ["application/json", "text/plain"] }));
app.use(express.urlencoded({ extended: false, limit: "16kb" }));
app.use(cookieParser());

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

// Simple in-memory rate limiter for auth endpoints - a brute-force guard, not
// a replacement for a real limiter; fine for single-instance deployment.
const attempts = new Map();
function rateLimit(max, windowMs) {
  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    const entry = attempts.get(key) ?? { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }
    entry.count += 1;
    attempts.set(key, entry);
    if (entry.count > max) {
      return res.status(429).send("Too many attempts, try again later.");
    }
    next();
  };
}

app.use("/ghostframemedia-admin/login", rateLimit(10, 60_000));
app.use("/ghostframemedia-admin/setup", rateLimit(10, 60_000));

app.use(asyncHandler(attachAdminUser));
app.use(trackRouter);
app.use(appRouter);
app.use(adminRouter);

app.get("/", (_req, res) => res.redirect("/ghostframemedia-admin"));
// Fast liveness check for Render health checks and keep-awake pings. It does
// not touch the database, so a database outage cannot restart-loop the app.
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

// Final error handler - anything that reached here (thrown sync, or passed to
// next(err) by asyncHandler) gets a generic response instead of a crash.
app.use((err, _req, res, _next) => {
  console.error("request error:", err);
  if (res.headersSent) return;
  res.status(500).send("Something went wrong.");
});

await initSchema();
app.listen(PORT, () => {
  console.log(`ghostframe-admin-api listening on :${PORT}`);
});
