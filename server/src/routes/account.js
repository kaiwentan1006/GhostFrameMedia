/** OAuth sign-in, desktop device sign-in, account profile, quota, teams, billing. */

import crypto from "node:crypto";
import { Router } from "express";
import { asyncHandler } from "../async-handler.js";
import { siteUrl } from "../config.js";
import { defaultOAuth, OAuthError } from "../oauth.js";
import { PLANS } from "../plans.js";
import {
  AccountError,
  OAUTH_STATE_TTL_MS,
  acceptTeamInvite,
  approveDeviceRequest,
  buildProfile,
  consumeGeneration,
  createLoginCode,
  createSession,
  createTeamInvite,
  deleteAllSessions,
  deleteSession,
  exchangeLoginCode,
  findOrCreateUserForOAuth,
  getDeviceRequest,
  getSession,
  getUserById,
  leaveTeam,
  pollDeviceRequest,
  purchasePlanWithCredits,
  removeTeamMember,
  setAutoRenew,
  startDeviceRequest,
  updatePlan,
} from "../accounts.js";
import { db } from "../db.js";
import {
  applyCryptoIpn,
  createCryptoTopup,
  cryptoBillingConfigured,
  getCryptoTopup,
  listCryptoTopups,
  reconcileCryptoTopup,
} from "../billing.js";

const bearer = (req) => {
  const header = String(req.headers.authorization || "");
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
};

export function accountRouter({ oauth = defaultOAuth } = {}) {
  const router = Router();

  const requireAuth = asyncHandler(async (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    const token = bearer(req);
    const found = token ? await getSession(token) : null;
    if (!found) {
      return next(new AccountError("unauthorized", 401, "Sign in to continue."));
    }
    req.accountToken = token;
    req.accountSession = found.session;
    req.accountUser = found.user;
    next();
  });

  const profileFor = async (user) => buildProfile(user, { billingConfigured: cryptoBillingConfigured() });

  // ---------------------------------------------------------------- auth

  router.get("/api/auth/providers", (_req, res) => {
    res.json({ providers: oauth.providers() });
  });

  router.get(
    "/api/auth/start",
    asyncHandler(async (req, res) => {
      const provider = oauth.normalizeProvider(req.query.provider);
      if (!provider) return res.status(400).send("Unknown sign-in provider.");
      if (!oauth.isConfigured(provider)) {
        return res.status(503).send(`${provider} sign-in is not configured on this server.`);
      }
      const flow = req.query.flow === "device" ? "device" : "web";
      let deviceCode = null;
      let deviceHash = null;
      if (flow === "device") {
        const request = await getDeviceRequest(req.query.device);
        if (!request || request.status !== "pending" || Date.parse(request.expires_at) <= Date.now()) {
          return res.redirect(`${siteUrl()}/account/?error=device_expired`);
        }
        deviceCode = request.code;
        deviceHash = request.device_hash;
      }
      const refCode = typeof req.query.ref === "string" ? req.query.ref.slice(0, 32) : null;
      const state = crypto.randomBytes(24).toString("hex");
      const pkce = oauth.pkcePair();
      const expiresAt = new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString();
      await db.execute({
        sql: `INSERT INTO oauth_states (state, provider, flow, device_code, device_hash, ref_code, code_verifier, expires_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [state, provider, flow, deviceCode, deviceHash, refCode, pkce.verifier, expiresAt],
      });
      const url = oauth.buildAuthorizeUrl(provider, state, pkce.challenge);
      res.redirect(url);
    })
  );

  router.get(
    "/api/auth/callback/:provider",
    asyncHandler(async (req, res) => {
      const provider = oauth.normalizeProvider(req.params.provider);
      const fail = (code) => res.redirect(`${siteUrl()}/account/?error=${encodeURIComponent(code)}`);
      if (!provider) return fail("unknown_provider");
      if (req.query.error) return fail("oauth_denied");
      const stateValue = String(req.query.state || "");
      const stateRow = stateValue
        ? (
            await db.execute({
              sql: "SELECT * FROM oauth_states WHERE state = ?",
              args: [stateValue],
            })
          ).rows[0]
        : null;
      if (!stateRow || Date.parse(stateRow.expires_at) <= Date.now()) return fail("oauth_state");
      await db.execute({ sql: "DELETE FROM oauth_states WHERE state = ?", args: [stateValue] });
      if (stateRow.provider !== provider) return fail("oauth_state");
      const code = String(req.query.code || "");
      if (!code) return fail("oauth_denied");

      let user;
      try {
        const profile = await oauth.exchangeCodeForProfile(provider, {
          code,
          codeVerifier: stateRow.code_verifier,
        });
        const result = await findOrCreateUserForOAuth(provider, profile, { refCode: stateRow.ref_code });
        user = result.user;
      } catch (error) {
        if (error instanceof OAuthError) {
          console.error("oauth exchange failed:", error.code, error.message);
          return fail(error.code === "provider_not_configured" ? "provider_not_configured" : "oauth_failed");
        }
        throw error;
      }

      if (stateRow.flow === "device") {
        const deviceCode = stateRow.device_code;
        try {
          await approveDeviceRequest(deviceCode, user.id);
        } catch (error) {
          if (error instanceof AccountError) {
            // Send the browser back to the device page so it can show the
            // reason and let the user sign in with the right account.
            return res.redirect(
              `${siteUrl()}/account/?device=${encodeURIComponent(deviceCode || "")}&error=${encodeURIComponent(error.code)}`
            );
          }
          throw error;
        }
        return res.redirect(`${siteUrl()}/account/?device=done`);
      }

      const loginCode = await createLoginCode(user.id);
      res.redirect(`${siteUrl()}/account/?login=${encodeURIComponent(loginCode)}`);
    })
  );

  router.post(
    "/api/auth/exchange",
    asyncHandler(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const code = String(req.body?.code || "");
      if (!code) throw new AccountError("invalid_code", 400, "A sign-in code is required.");
      const result = await exchangeLoginCode(code);
      res.json({ token: result.token, expiresAt: result.expiresAt, profile: await profileFor(result.user) });
    })
  );

  router.post(
    "/api/auth/logout",
    requireAuth,
    asyncHandler(async (req, res) => {
      await deleteSession(req.accountToken);
      res.json({ ok: true });
    })
  );

  router.post(
    "/api/auth/logout-all",
    requireAuth,
    asyncHandler(async (req, res) => {
      await deleteAllSessions(req.accountUser.id);
      res.json({ ok: true });
    })
  );

  // ------------------------------------------------------ device sign-in

  router.post(
    "/api/account/device/start",
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const result = await startDeviceRequest({
        deviceId: body.deviceId,
        components: body.components,
        appVersion: body.appVersion,
      });
      res.json(result);
    })
  );

  router.post(
    "/api/account/device/poll",
    asyncHandler(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const body = req.body ?? {};
      const result = await pollDeviceRequest({ code: body.code, deviceId: body.deviceId });
      res.json(result);
    })
  );

  router.post(
    "/api/account/device/approve",
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await approveDeviceRequest(req.body?.code, req.accountUser.id);
      res.json({ approved: true, expiresAt: result.expires_at });
    })
  );

  // ----------------------------------------------------------- account

  router.get(
    "/api/account/profile",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({ profile: await profileFor(req.accountUser) });
    })
  );

  router.post(
    "/api/account/plan/purchase",
    requireAuth,
    asyncHandler(async (req, res) => {
      const purchase = await purchasePlanWithCredits(req.accountUser.id, req.body?.plan, {
        expectedPlanRenewsAt: req.body?.expectedPlanRenewsAt ?? null,
      });
      const user = await getUserById(req.accountUser.id);
      res.json({ purchase, profile: await profileFor(user) });
    })
  );

  router.post(
    "/api/account/plan/auto-renew",
    requireAuth,
    asyncHandler(async (req, res) => {
      const enabled = req.body?.enabled === true;
      const user = await setAutoRenew(req.accountUser.id, enabled);
      res.json({ profile: await profileFor(user) });
    })
  );

  router.get(
    "/api/billing/topups",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({ topups: await listCryptoTopups(req.accountUser.id) });
    })
  );

  router.get(
    "/api/billing/topups/:topupId",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({ topup: await getCryptoTopup(req.accountUser.id, req.params.topupId) });
    })
  );

  router.post(
    "/api/billing/topups/:topupId/reconcile",
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await reconcileCryptoTopup(req.accountUser.id, req.params.topupId);
      if (result.credited) {
        const user = await getUserById(req.accountUser.id);
        result.profile = await profileFor(user);
      }
      res.json(result);
    })
  );

  router.post(
    "/api/billing/topups",
    requireAuth,
    asyncHandler(async (req, res) => {
      const topup = await createCryptoTopup(req.accountUser.id, {
        amountCents: req.body?.amountCents,
        currency: req.body?.currency,
      });
      res.status(201).json({ topup });
    })
  );

  router.post(
    "/api/account/consume",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const result = await consumeGeneration(req.accountUser, {
        mode: body.mode,
        regenerate: body.regenerate === true,
      });
      const user = await getUserById(req.accountUser.id);
      res.json({ ...result, profile: await profileFor(user) });
    })
  );

  // -------------------------------------------------------------- teams

  router.post(
    "/api/account/team/invite",
    requireAuth,
    asyncHandler(async (req, res) => {
      const invite = await createTeamInvite(req.accountUser, { email: req.body?.email });
      const user = await getUserById(req.accountUser.id);
      res.json({ ...invite, profile: await profileFor(user) });
    })
  );

  router.post(
    "/api/account/team/accept",
    requireAuth,
    asyncHandler(async (req, res) => {
      await acceptTeamInvite(req.accountUser, req.body?.token);
      const user = await getUserById(req.accountUser.id);
      res.json({ profile: await profileFor(user) });
    })
  );

  router.delete(
    "/api/account/team/members/:userId",
    requireAuth,
    asyncHandler(async (req, res) => {
      await removeTeamMember(req.accountUser, req.params.userId);
      const user = await getUserById(req.accountUser.id);
      res.json({ profile: await profileFor(user) });
    })
  );

  router.post(
    "/api/account/team/leave",
    requireAuth,
    asyncHandler(async (req, res) => {
      await leaveTeam(req.accountUser);
      const user = await getUserById(req.accountUser.id);
      res.json({ profile: await profileFor(user) });
    })
  );

  router.post(
    "/api/billing/crypto/ipn",
    asyncHandler(async (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        throw new AccountError("invalid_payment_notification", 400, "Payment notification must be signed JSON.");
      }
      let payload;
      try {
        payload = JSON.parse(req.body.toString("utf8"));
      } catch {
        throw new AccountError("invalid_payment_notification", 400, "Payment notification is not valid JSON.");
      }
      res.json(await applyCryptoIpn(payload, req.get("x-nowpayments-sig")));
    })
  );

  return router;
}

export { PLANS, updatePlan };
