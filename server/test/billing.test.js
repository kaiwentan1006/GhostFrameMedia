import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "gf-billing-test-"));
process.env.TURSO_DATABASE_URL = `file:${join(dir, "billing.db")}`;
process.env.TURSO_AUTH_TOKEN = "";
process.env.SITE_URL = "https://site.test";
process.env.PUBLIC_API_URL = "https://api.test";
process.env.ALLOWED_ORIGIN = "https://site.test";
process.env.NODE_ENV = "test";
process.env.NOWPAYMENTS_API_KEY = "test-api-key";
process.env.NOWPAYMENTS_IPN_SECRET = "test-ipn-secret";
process.env.NOWPAYMENTS_EMAIL = "billing@example.test";
process.env.NOWPAYMENTS_PASSWORD = "test-merchant-password";

const { db, initSchema } = await import("../src/db.js");
const billing = await import("../src/billing.js");
const accounts = await import("../src/accounts.js");
const { createApp } = await import("../src/app.js");

await initSchema();

const app = createApp({ enableAdmin: false });
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const httpFetch = globalThis.fetch;
test.after(async () => {
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  db.close();
});

async function createUser(id, { balanceCents = 0, plan = "free", renewsAt = null, autoRenew = false } = {}) {
  await db.execute({
    sql: `INSERT INTO users
            (id, email, email_norm, name, plan, plan_status, plan_renews_at, credit_balance_cents, auto_renew, referral_code)
          VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
    args: [id, `${id}@example.com`, `${id}@example.com`, id, plan, renewsAt, balanceCents, autoRenew ? 1 : 0, `REF${id}`],
  });
}

async function read(sql, args = []) {
  const result = await db.execute({ sql, args });
  return result.rows[0] ?? null;
}

function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((result, key) => {
      result[key] = sortObject(value[key]);
      return result;
    }, {});
  }
  return value;
}

function signIpn(payload) {
  return crypto
    .createHmac("sha512", process.env.NOWPAYMENTS_IPN_SECRET)
    .update(JSON.stringify(sortObject(payload)))
    .digest("hex");
}

async function postIpn(payload, signature = signIpn(payload)) {
  const response = await httpFetch(`${base}/api/billing/crypto/ipn`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-nowpayments-sig": signature },
    body: JSON.stringify(payload),
  });
  return { status: response.status, data: await response.json() };
}

async function postReconcile(topupId, token = "") {
  const response = await httpFetch(`${base}/api/billing/topups/${encodeURIComponent(topupId)}/reconcile`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  return { status: response.status, data: await response.json() };
}

test("signed finished invoice credits once, completes referral, and spends a reward", async () => {
  const originalFetch = globalThis.fetch;
  let invoiceRequest;
  let paymentRequest;
  globalThis.fetch = async (url, options) => {
    const requestUrl = String(url);
    if (requestUrl.endsWith("/auth")) {
      return new Response(JSON.stringify({ token: "test-provider-token" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (requestUrl.endsWith("/invoice")) {
      invoiceRequest = { url: requestUrl, options };
      return new Response(JSON.stringify({ id: 417, invoice_url: "https://nowpayments.io/payment/?iid=417" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (requestUrl.includes("/payment/?")) {
      paymentRequest = { url: requestUrl, options };
      assert.equal(paymentRequest.options.headers.Authorization, "Bearer test-provider-token");
      assert.equal(paymentRequest.options.headers["x-api-key"], "test-api-key");
      const orderId = JSON.parse(invoiceRequest.options.body).order_id;
      return new Response(JSON.stringify({
        data: [{
          payment_id: 901,
          invoice_id: 417,
          payment_status: "finished",
          price_amount: 25,
          price_currency: "usd",
          pay_amount: 0.0005,
          actually_paid: 0.0005,
          pay_currency: "btc",
          order_id: orderId,
        }],
        pagesCount: 1,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error(`unexpected provider request: ${requestUrl}`);
  };

  try {
    await createUser("referrer", { balanceCents: 2000 });
    await createUser("invitee");
    await db.execute({
      sql: "INSERT INTO referrals (id, referrer_user_id, invitee_user_id, status) VALUES ('ref-1', 'referrer', 'invitee', 'pending')",
    });

    const topup = await billing.createCryptoTopup("invitee", { amountCents: 2500, currency: "btc" });
    assert.equal(invoiceRequest.url, "https://api.nowpayments.io/v1/invoice");
    assert.equal(invoiceRequest.options.headers["x-api-key"], "test-api-key");
    const requestBody = JSON.parse(invoiceRequest.options.body);
    assert.equal(requestBody.price_amount, 25);
    assert.equal(requestBody.price_currency, "usd");
    assert.equal(requestBody.pay_currency, "btc");
    assert.equal(requestBody.order_id, topup.id);
    assert.equal(requestBody.ipn_callback_url, "https://api.test/api/billing/crypto/ipn");
    assert.equal(topup.status, "pending");
    assert.equal(topup.invoiceUrl, "https://nowpayments.io/payment/?iid=417");

    const waiting = {
      order_id: topup.id,
      invoice_id: 417,
      payment_status: "waiting",
      price_amount: 25,
      price_currency: "usd",
      pay_currency: "btc",
      parent_payment_id: null,
      fee: { currency: "btc", amount: 0.0001 },
      payment_extra_ids: [5513339153],
    };
    const rejected = await postIpn(waiting, "0".repeat(128));
    assert.equal(rejected.status, 401);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 0);

    const pending = await postIpn(waiting);
    assert.equal(pending.status, 200);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 0);
    const confirming = await postIpn({ ...waiting, payment_status: "confirmed" });
    assert.equal(confirming.status, 200);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 0);

    const mismatched = await postIpn({ ...waiting, payment_status: "finished", price_amount: 24 });
    assert.equal(mismatched.status, 400);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 0);
    const wrongCoin = await postIpn({ ...waiting, payment_status: "finished", pay_currency: "eth" });
    assert.equal(wrongCoin.status, 400);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 0);
    const wrongPriceCurrency = await postIpn({ ...waiting, payment_status: "finished", price_currency: "eur" });
    assert.equal(wrongPriceCurrency.status, 400);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 0);
    const wrongInvoice = await postIpn({ ...waiting, payment_status: "finished", invoice_id: 418 });
    assert.equal(wrongInvoice.status, 400);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 0);
    const missingInvoice = { ...waiting, payment_status: "finished" };
    delete missingInvoice.invoice_id;
    assert.equal((await postIpn(missingInvoice)).status, 400);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 0);

    const finished = { ...waiting, payment_status: "finished" };
    const duplicateCallbacks = await Promise.all([postIpn(finished), postIpn(finished)]);
    assert.deepEqual(duplicateCallbacks.map((result) => result.status), [200, 200]);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invitee'")).credit_balance_cents), 2500);
    assert.match(paymentRequest.url, /invoiceId=417$/);
    assert.equal((await read("SELECT provider_payment_id FROM crypto_topups WHERE id = ?", [topup.id])).provider_payment_id, "901");
    assert.equal(Number((await read("SELECT COUNT(*) AS n FROM credit_ledger WHERE reference_type = 'crypto_topup' AND reference_id = ?", [topup.id])).n), 1);
    assert.equal((await read("SELECT status FROM crypto_topups WHERE id = ?", [topup.id])).status, "finished");
    assert.equal((await read("SELECT status FROM referrals WHERE id = 'ref-1'")).status, "completed");
    assert.equal((await read("SELECT status FROM referral_rewards WHERE user_id = 'referrer'")).status, "available");

    const purchase = await accounts.purchasePlanWithCredits("referrer", "premium", { expectedPlanRenewsAt: null });
    assert.equal(purchase.chargedCents, 750);
    assert.equal(purchase.discountPercent, 50);
    assert.equal(purchase.balanceCents, 1250);
    const referrer = await read("SELECT plan, auto_renew, credit_balance_cents FROM users WHERE id = 'referrer'");
    assert.equal(referrer.plan, "premium");
    assert.equal(Number(referrer.auto_renew), 1);
    assert.equal(Number(referrer.credit_balance_cents), 1250);
    assert.equal((await read("SELECT status FROM referral_rewards WHERE user_id = 'referrer'")).status, "applied");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("finished notifications wait until the provider invoice id is stored", async () => {
  const originalFetch = globalThis.fetch;
  let releaseInvoice;
  let startInvoice;
  const invoiceStarted = new Promise((resolve) => { startInvoice = resolve; });
  let pendingCreate;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/auth")) {
      return new Response(JSON.stringify({ token: "test-provider-token" }), { status: 200 });
    }
    if (String(url).includes("/payment/?")) {
      return new Response(JSON.stringify({
        data: [{
          payment_id: 902,
          invoice_id: 418,
          payment_status: "finished",
          price_amount: 10,
          price_currency: "usd",
          pay_amount: 0.0002,
          actually_paid: 0.0002,
          pay_currency: "eth",
          order_id: (await read("SELECT id FROM crypto_topups WHERE user_id = 'invoice-race'")).id,
        }],
        pagesCount: 1,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Promise((resolve) => {
      releaseInvoice = resolve;
      startInvoice();
    });
  };

  try {
    await createUser("invoice-race");
    pendingCreate = billing.createCryptoTopup("invoice-race", { amountCents: 1000, currency: "eth" });
    await invoiceStarted;
    const order = await read("SELECT id FROM crypto_topups WHERE user_id = 'invoice-race'");
    const payload = {
      order_id: order.id,
      invoice_id: 418,
      payment_status: "finished",
      price_amount: 10,
      price_currency: "usd",
      pay_currency: "eth",
    };

    const early = await postIpn(payload);
    assert.equal(early.status, 503);
    assert.equal((await postIpn({ ...payload, payment_status: "expired" })).status, 503);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invoice-race'")).credit_balance_cents), 0);

    releaseInvoice(new Response(JSON.stringify({ id: 418, invoice_url: "https://nowpayments.io/payment/?iid=418" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    const topup = await pendingCreate;
    pendingCreate = null;
    assert.equal(topup.status, "pending");
    assert.equal((await postIpn(payload)).status, 200);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'invoice-race'")).credit_balance_cents), 1000);
    assert.equal(Number((await read("SELECT COUNT(*) AS n FROM credit_ledger WHERE reference_type = 'crypto_topup' AND reference_id = ?", [topup.id])).n), 1);
  } finally {
    if (releaseInvoice) {
      releaseInvoice(new Response(JSON.stringify({ id: 418, invoice_url: "https://nowpayments.io/payment/?iid=418" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }));
    }
    globalThis.fetch = originalFetch;
    if (pendingCreate) await pendingCreate.catch(() => {});
  }
});

test("sandbox mode creates invoices against the provider sandbox endpoint", async () => {
  const originalFetch = globalThis.fetch;
  const originalEnvironment = process.env.NOWPAYMENTS_ENVIRONMENT;
  globalThis.fetch = async (url) => {
    assert.equal(String(url), "https://api-sandbox.nowpayments.io/v1/invoice");
    return new Response(JSON.stringify({ id: 801, invoice_url: "https://nowpayments.io/payment/?iid=801" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    process.env.NOWPAYMENTS_ENVIRONMENT = "sandbox";
    await createUser("sandbox-invoice");
    const topup = await billing.createCryptoTopup("sandbox-invoice", { amountCents: 1000, currency: "sol" });
    assert.equal(topup.status, "pending");
    assert.equal(topup.invoiceUrl, "https://nowpayments.io/payment/?iid=801");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalEnvironment === undefined) delete process.env.NOWPAYMENTS_ENVIRONMENT;
    else process.env.NOWPAYMENTS_ENVIRONMENT = originalEnvironment;
  }
});

test("background reconciliation checks pending and expired top-ups idempotently", async () => {
  const originalFetch = globalThis.fetch;
  const orderByInvoice = new Map();
  let nextInvoiceId = 920;
  let unpaidOrderId = "";
  globalThis.fetch = async (url, options) => {
    const requestUrl = String(url);
    if (requestUrl.endsWith("/auth")) {
      return new Response(JSON.stringify({ token: "test-provider-token" }), { status: 200 });
    }
    if (requestUrl.endsWith("/invoice")) {
      const body = JSON.parse(options.body);
      const invoiceId = nextInvoiceId++;
      orderByInvoice.set(String(invoiceId), body.order_id);
      return new Response(JSON.stringify({
        id: invoiceId,
        invoice_url: `https://nowpayments.io/payment/?iid=${invoiceId}`,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    const invoiceId = new URL(requestUrl).searchParams.get("invoiceId");
    const orderId = orderByInvoice.get(invoiceId);
    assert.ok(orderId, `unexpected invoice lookup: ${invoiceId}`);
    const data = orderId === unpaidOrderId ? [] : [{
      payment_id: Number(invoiceId) + 10_000,
      invoice_id: Number(invoiceId),
      payment_status: "finished",
      price_amount: 10,
      price_currency: "usd",
      pay_amount: 0.0005,
      actually_paid: 0.0005,
      pay_currency: "btc",
      order_id: orderId,
    }];
    return new Response(JSON.stringify({ data, pagesCount: 1 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    await db.execute("DELETE FROM crypto_topups WHERE status IN ('pending', 'expired')");
    await createUser("background-pending");
    await createUser("background-expired");
    await createUser("background-waiting");
    const pending = await billing.createCryptoTopup("background-pending", { amountCents: 1000, currency: "btc" });
    const expired = await billing.createCryptoTopup("background-expired", { amountCents: 1000, currency: "btc" });
    const waiting = await billing.createCryptoTopup("background-waiting", { amountCents: 1000, currency: "btc" });
    unpaidOrderId = waiting.id;
    await db.execute({ sql: "UPDATE crypto_topups SET status = 'expired' WHERE id = ?", args: [expired.id] });

    const firstPass = await billing.reconcilePendingCryptoTopups();
    assert.deepEqual(firstPass, { checked: 3, credited: 2, needsReview: 0, failed: 0 });
    assert.equal((await read("SELECT status FROM crypto_topups WHERE id = ?", [pending.id])).status, "finished");
    assert.equal((await read("SELECT status FROM crypto_topups WHERE id = ?", [expired.id])).status, "finished");
    assert.equal((await read("SELECT status FROM crypto_topups WHERE id = ?", [waiting.id])).status, "pending");
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'background-pending'")).credit_balance_cents), 1000);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'background-expired'")).credit_balance_cents), 1000);

    const secondPass = await billing.reconcilePendingCryptoTopups();
    assert.deepEqual(secondPass, { checked: 0, credited: 0, needsReview: 0, failed: 0 });
    for (const order of [pending, expired]) {
      assert.equal(Number((await read(
        "SELECT COUNT(*) AS n FROM credit_ledger WHERE reference_type = 'crypto_topup' AND reference_id = ?",
        [order.id]
      )).n), 1);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("expired top-ups flag repeated late deposits and credit a standalone completion once", async () => {
  const originalFetch = globalThis.fetch;
  let lateOrderId;
  const latePayments = [
    {
      payment_id: 911,
      invoice_id: 912,
      payment_status: "expired",
      price_amount: 10,
      price_currency: "usd",
      pay_amount: 0.0005,
      actually_paid: 0.0003,
      pay_currency: "btc",
      order_id: lateOrderId,
    },
    {
      payment_id: 913,
      parent_payment_id: 911,
      origin_type: "REPEATED",
      invoice_id: 912,
      payment_status: "finished",
      price_amount: 10,
      price_currency: "usd",
      pay_amount: 0.0005,
      actually_paid: 0.0002,
      pay_currency: "btc",
      order_id: lateOrderId,
    },
  ];
  globalThis.fetch = async (url, options) => {
    if (String(url).endsWith("/auth")) {
      return new Response(JSON.stringify({ token: "test-provider-token" }), { status: 200 });
    }
    if (String(url).endsWith("/invoice")) {
      return new Response(JSON.stringify({ id: 912, invoice_url: "https://nowpayments.io/payment/?iid=912" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    assert.match(String(url), /\/payment\/\?limit=500&page=0&invoiceId=912$/);
    assert.equal(options.headers["x-api-key"], "test-api-key");
    return new Response(JSON.stringify({ data: latePayments, pagesCount: 1 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    await createUser("late-deposit");
    const topup = await billing.createCryptoTopup("late-deposit", { amountCents: 1000, currency: "btc" });
    lateOrderId = topup.id;
    const session = await accounts.createSession("late-deposit");
    assert.equal((await postReconcile(topup.id)).status, 401);
    const expired = {
      order_id: topup.id,
      invoice_id: 912,
      payment_status: "expired",
      price_amount: 10,
      price_currency: "usd",
      pay_currency: "btc",
    };
    assert.equal((await postIpn(expired)).status, 200);
    assert.equal((await read("SELECT status FROM crypto_topups WHERE id = ?", [topup.id])).status, "expired");

    const repeatedFinished = { ...expired, payment_status: "finished" };
    const repeatedNotification = await postIpn(repeatedFinished);
    assert.equal(repeatedNotification.status, 200);
    assert.equal(repeatedNotification.data.needsReview, true);

    const repeated = await postReconcile(topup.id, session.token);
    assert.equal(repeated.status, 200);
    assert.equal(repeated.data.credited, false);
    assert.equal(repeated.data.needsReview, true);
    assert.equal(repeated.data.topup.status, "review");
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'late-deposit'")).credit_balance_cents), 0);

    latePayments.splice(0, latePayments.length, {
      payment_id: 914,
      invoice_id: 912,
      payment_status: "finished",
      price_amount: 10,
      price_currency: "usd",
      pay_amount: 0.0005,
      actually_paid: 0.0005,
      pay_currency: "btc",
      order_id: lateOrderId,
    });
    const reconciled = await postReconcile(topup.id, session.token);
    assert.equal(reconciled.status, 200);
    assert.equal(reconciled.data.credited, true);
    assert.equal(reconciled.data.topup.status, "finished");
    assert.equal(reconciled.data.profile.billing.balanceCents, 1000);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'late-deposit'")).credit_balance_cents), 1000);
    assert.equal((await read("SELECT provider_payment_id FROM crypto_topups WHERE id = ?", [topup.id])).provider_payment_id, "914");

    const duplicate = await postReconcile(topup.id, session.token);
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.data.credited, false);
    assert.equal(Number((await read("SELECT credit_balance_cents FROM users WHERE id = 'late-deposit'")).credit_balance_cents), 1000);
    assert.equal(Number((await read("SELECT COUNT(*) AS n FROM credit_ledger WHERE reference_type = 'crypto_topup' AND reference_id = ?", [topup.id])).n), 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("due paid plans renew atomically from credit and expire when short", async () => {
  const past = new Date(Date.now() - 60_000).toISOString();
  await createUser("renewal-funded", { balanceCents: 5000, plan: "premium", renewsAt: past, autoRenew: true });
  await createUser("renewal-short", { balanceCents: 1000, plan: "premium", renewsAt: past, autoRenew: true });
  await createUser("renewal-max-short", { balanceCents: 1000, plan: "max", renewsAt: past, autoRenew: true });
  await createUser("renewal-max-member");
  const maxTeam = await accounts.ensureTeamForOwner("renewal-max-short");
  await db.execute({
    sql: "INSERT INTO team_members (team_id, user_id, role) VALUES (?, 'renewal-max-member', 'member')",
    args: [maxTeam.id],
  });
  await db.execute({
    sql: "INSERT INTO team_invites (token_hash, team_id, created_by, status, expires_at) VALUES ('renewal-max-invite', ?, 'renewal-max-short', 'pending', ?)",
    args: [maxTeam.id, new Date(Date.now() + 60_000).toISOString()],
  });

  const renewalRuns = await Promise.all([accounts.processPlanRenewals(), accounts.processPlanRenewals()]);
  assert.equal(renewalRuns.reduce((sum, count) => sum + count, 0), 1);
  const funded = await read("SELECT plan_status, auto_renew, plan_renews_at, credit_balance_cents FROM users WHERE id = 'renewal-funded'");
  assert.equal(funded.plan_status, "active");
  assert.equal(Number(funded.auto_renew), 1);
  assert.ok(Date.parse(funded.plan_renews_at) > Date.now());
  assert.equal(Number(funded.credit_balance_cents), 3501);
  assert.equal(Number((await read("SELECT COUNT(*) AS n FROM credit_ledger WHERE user_id = 'renewal-funded' AND entry_type = 'plan_renewal'")).n), 1);
  assert.equal(Number((await read("SELECT amount_cents FROM credit_ledger WHERE user_id = 'renewal-funded' AND entry_type = 'plan_renewal'")).amount_cents), -1499);

  const short = await read("SELECT plan_status, auto_renew, credit_balance_cents FROM users WHERE id = 'renewal-short'");
  assert.equal(short.plan_status, "expired");
  assert.equal(Number(short.auto_renew), 0);
  assert.equal(Number(short.credit_balance_cents), 1000);
  assert.equal(Number((await read("SELECT COUNT(*) AS n FROM credit_ledger WHERE user_id = 'renewal-short' AND entry_type = 'plan_renewal'")).n), 0);

  const maxShort = await read("SELECT plan_status, auto_renew, credit_balance_cents FROM users WHERE id = 'renewal-max-short'");
  assert.equal(maxShort.plan_status, "expired");
  assert.equal(Number(maxShort.auto_renew), 0);
  assert.equal(Number(maxShort.credit_balance_cents), 1000);
  assert.equal(Number((await read("SELECT COUNT(*) AS n FROM team_members WHERE team_id = ? AND role = 'member'", [maxTeam.id])).n), 0);
  assert.equal((await read("SELECT status FROM team_invites WHERE token_hash = 'renewal-max-invite'")).status, "revoked");
  assert.equal(Number((await read("SELECT COUNT(*) AS n FROM credit_ledger WHERE user_id = 'renewal-max-short' AND entry_type = 'plan_renewal'")).n), 0);
  const maxMember = await accounts.getUserById("renewal-max-member");
  assert.equal((await accounts.resolveAccess(maxMember)).planId, "free");

  assert.equal(await accounts.processPlanRenewals(), 0);
  assert.equal(Number((await read("SELECT COUNT(*) AS n FROM credit_ledger WHERE user_id = 'renewal-funded' AND entry_type = 'plan_renewal'")).n), 1);
});
