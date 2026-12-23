import crypto from "node:crypto";
import { db } from "./db.js";
import { apiBaseUrl, siteUrl } from "./config.js";
import { AccountError } from "./accounts.js";

const API_ROOTS = Object.freeze({
  production: "https://api.nowpayments.io/v1",
  sandbox: "https://api-sandbox.nowpayments.io/v1",
});
const CURRENCIES = new Set(["btc", "eth", "sol"]);
export const TOPUP_MIN_CENTS = 1_000;
export const TOPUP_MAX_CENTS = 50_000;
export const CRYPTO_TOPUP_RECONCILE_INTERVAL_MS = 60_000;
const CRYPTO_TOPUP_RECONCILE_BATCH_SIZE = 25;
let providerToken = "";
let providerTokenExpiresAt = 0;
let providerTokenPromise = null;

const nowIso = () => new Date().toISOString();

async function one(executor, sql, args = []) {
  const result = await executor.execute({ sql, args });
  return result.rows[0] ?? null;
}

function dollarsToCents(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const cents = Math.round(parsed * 100);
  return Math.abs(parsed * 100 - cents) < 0.001 ? cents : null;
}

function sortedJson(value) {
  if (Array.isArray(value)) {
    return value.map(sortedJson);
  }
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((result, key) => {
      result[key] = sortedJson(value[key]);
      return result;
    }, {});
  }
  return value;
}

function ipnSignatureIsValid(payload, signature) {
  const secret = String(process.env.NOWPAYMENTS_IPN_SECRET ?? "").trim();
  const supplied = String(signature ?? "").trim().toLowerCase();
  if (!secret || !/^[a-f0-9]{128}$/.test(supplied)) return false;
  const expected = crypto
    .createHmac("sha512", secret)
    .update(JSON.stringify(sortedJson(payload)))
    .digest();
  const actual = Buffer.from(supplied, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function cryptoBillingConfigured() {
  const environment = String(process.env.NOWPAYMENTS_ENVIRONMENT ?? "").trim().toLowerCase();
  return Boolean(
    (!environment || Object.hasOwn(API_ROOTS, environment)) &&
    String(process.env.NOWPAYMENTS_API_KEY ?? "").trim() &&
    String(process.env.NOWPAYMENTS_IPN_SECRET ?? "").trim() &&
    String(process.env.NOWPAYMENTS_EMAIL ?? "").trim() &&
    String(process.env.NOWPAYMENTS_PASSWORD ?? "").trim()
  );
}

function providerApiRoot() {
  const environment = String(process.env.NOWPAYMENTS_ENVIRONMENT ?? "production").trim().toLowerCase() || "production";
  const root = API_ROOTS[environment];
  if (!root) throw new AccountError("billing_unavailable", 503, "Crypto payments are configured with an unsupported environment.");
  return root;
}

function tokenExpiry(token) {
  try {
    const payload = JSON.parse(Buffer.from(String(token).split(".")[1], "base64url").toString("utf8"));
    if (Number.isFinite(Number(payload.exp))) return Number(payload.exp) * 1000;
  } catch {
    // Use a short cache window when a provider token cannot be decoded.
  }
  return Date.now() + 4 * 60_000;
}

async function getProviderAuthToken() {
  if (providerToken && providerTokenExpiresAt > Date.now() + 30_000) return providerToken;
  if (providerTokenPromise) return providerTokenPromise;
  const email = String(process.env.NOWPAYMENTS_EMAIL ?? "").trim();
  const password = String(process.env.NOWPAYMENTS_PASSWORD ?? "");
  if (!email || !password) {
    throw new AccountError("billing_unavailable", 503, "Payment-history verification is not configured.");
  }

  providerTokenPromise = (async () => {
    let response;
    try {
      response = await fetch(`${providerApiRoot()}/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new AccountError("billing_provider_unavailable", 502, "Could not authenticate with the crypto payment service. Try again.");
    }

    let data = {};
    try {
      data = await response.json();
    } catch {
      // Reject an incomplete response below without echoing provider contents.
    }
    if (!response.ok || typeof data?.token !== "string" || !data.token) {
      console.error("crypto payment authentication failed:", response.status, data?.message || data?.code || "provider error");
      throw new AccountError("billing_provider_auth_failed", 502, "Could not authenticate with the crypto payment service.");
    }
    providerToken = data.token;
    providerTokenExpiresAt = tokenExpiry(data.token);
    return providerToken;
  })();

  try {
    return await providerTokenPromise;
  } finally {
    providerTokenPromise = null;
  }
}

function clearProviderAuthToken() {
  providerToken = "";
  providerTokenExpiresAt = 0;
}

async function providerInvoice({ orderId, amountCents, currency }) {
  const apiKey = String(process.env.NOWPAYMENTS_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new AccountError("billing_unavailable", 503, "Crypto top-ups are not configured yet.");
  }

  let response;
  try {
    response = await fetch(`${providerApiRoot()}/invoice`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        price_amount: amountCents / 100,
        price_currency: "usd",
        pay_currency: currency,
        order_id: orderId,
        order_description: `GhostFrame account credit top-up: $${(amountCents / 100).toFixed(2)}`,
        ipn_callback_url: `${apiBaseUrl()}/api/billing/crypto/ipn`,
        success_url: `${siteUrl()}/account/?topup=${encodeURIComponent(orderId)}`,
        cancel_url: `${siteUrl()}/account/?topup=${encodeURIComponent(orderId)}`,
      }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new AccountError("billing_provider_unavailable", 502, "Could not reach the crypto payment service. Try again.");
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    // The response is validated below and details are never echoed to the user.
  }
  if (!response.ok) {
    console.error("crypto invoice request failed:", response.status, data?.message || data?.code || "provider error");
    throw new AccountError("billing_invoice_failed", 502, "Could not create a crypto invoice. Try again.");
  }

  let invoiceUrl;
  try {
    invoiceUrl = new URL(String(data.invoice_url ?? ""));
  } catch {
    throw new AccountError("billing_invoice_invalid", 502, "The crypto payment service returned an invalid invoice.");
  }
  if (invoiceUrl.protocol !== "https:" || !/(^|\.)nowpayments\.io$/i.test(invoiceUrl.hostname)) {
    throw new AccountError("billing_invoice_invalid", 502, "The crypto payment service returned an invalid invoice.");
  }
  if (!data.id) {
    throw new AccountError("billing_invoice_invalid", 502, "The crypto payment service returned an incomplete invoice.");
  }
  return { providerInvoiceId: String(data.id), invoiceUrl: invoiceUrl.toString() };
}

export async function createCryptoTopup(userId, { amountCents, currency } = {}) {
  if (!cryptoBillingConfigured()) {
    throw new AccountError("billing_unavailable", 503, "Crypto top-ups are not configured yet.");
  }
  const cents = Number(amountCents);
  const payCurrency = String(currency ?? "").trim().toLowerCase();
  if (!Number.isSafeInteger(cents) || cents < TOPUP_MIN_CENTS || cents > TOPUP_MAX_CENTS) {
    throw new AccountError("invalid_topup_amount", 400, "Choose a top-up between $10 and $500.");
  }
  if (!CURRENCIES.has(payCurrency)) {
    throw new AccountError("invalid_payment_currency", 400, "Choose BTC, ETH or SOL.");
  }

  const orderId = crypto.randomUUID();
  await db.execute({
    sql: `INSERT INTO crypto_topups (id, user_id, amount_cents, pay_currency, status)
          VALUES (?, ?, ?, ?, 'creating')`,
    args: [orderId, userId, cents, payCurrency],
  });

  try {
    const invoice = await providerInvoice({ orderId, amountCents: cents, currency: payCurrency });
    const updatedAt = nowIso();
    await db.execute({
      sql: `UPDATE crypto_topups
               SET provider_invoice_id = ?, invoice_url = ?,
                   status = CASE WHEN status IN ('finished', 'expired', 'failed') THEN status ELSE 'pending' END,
                   updated_at = ?
             WHERE id = ? AND user_id = ?`,
      args: [invoice.providerInvoiceId, invoice.invoiceUrl, updatedAt, orderId, userId],
    });
    return getCryptoTopup(userId, orderId);
  } catch (error) {
    await db.execute({
      sql: "UPDATE crypto_topups SET status = 'failed', updated_at = ? WHERE id = ? AND user_id = ?",
      args: [nowIso(), orderId, userId],
    });
    throw error;
  }
}

function publicTopup(row) {
  return {
    id: String(row.id),
    amountCents: Number(row.amount_cents),
    currency: String(row.pay_currency),
    status: String(row.status),
    invoiceUrl: row.invoice_url ?? null,
    createdAt: row.created_at,
    paidAt: row.paid_at ?? null,
  };
}

export async function listCryptoTopups(userId) {
  const result = await db.execute({
    sql: `SELECT id, amount_cents, pay_currency, status, invoice_url, created_at, paid_at
            FROM crypto_topups WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`,
    args: [userId],
  });
  return result.rows.map(publicTopup);
}

export async function getCryptoTopup(userId, topupId) {
  const row = await one(
    db,
    `SELECT id, amount_cents, pay_currency, status, invoice_url, created_at, paid_at
       FROM crypto_topups WHERE id = ? AND user_id = ?`,
    [topupId, userId]
  );
  if (!row) throw new AccountError("topup_not_found", 404, "Top-up not found.");
  return publicTopup(row);
}

async function providerPaymentsForInvoice(invoiceId) {
  const apiKey = String(process.env.NOWPAYMENTS_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new AccountError("billing_unavailable", 503, "Crypto top-ups are not configured yet.");
  }

  const payments = [];
  let page = 0;
  let pagesCount = 1;
  while (page < pagesCount) {
    const query = new URLSearchParams({ limit: "500", page: String(page), invoiceId: String(invoiceId) });
    let response;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const token = await getProviderAuthToken();
      try {
        response = await fetch(`${providerApiRoot()}/payment/?${query}`, {
          method: "GET",
          headers: { Authorization: `Bearer ${token}`, "x-api-key": apiKey },
          signal: AbortSignal.timeout(20_000),
        });
      } catch {
        throw new AccountError("billing_provider_unavailable", 502, "Could not verify the crypto payment. Try again.");
      }
      if (response.status !== 401 || attempt > 0) break;
      clearProviderAuthToken();
    }

    let data = {};
    try {
      data = await response.json();
    } catch {
      // Reject an incomplete response below without echoing provider contents.
    }
    if (!response.ok) {
      console.error("crypto payment lookup failed:", response.status, data?.message || data?.code || "provider error");
      throw new AccountError("billing_reconciliation_failed", 502, "Could not verify the crypto payment. Try again.");
    }
    if (!Array.isArray(data?.data)) {
      throw new AccountError("billing_reconciliation_invalid", 502, "The crypto payment service returned incomplete payment data.");
    }
    payments.push(...data.data);

    const reportedPages = Number(data.pagesCount);
    if (Number.isFinite(reportedPages) && reportedPages > 0) pagesCount = Math.ceil(reportedPages);
    else pagesCount = page + 1;
    if (pagesCount > 10) {
      throw new AccountError("billing_reconciliation_too_large", 502, "This invoice needs manual payment review.");
    }
    page += 1;
  }
  return payments;
}

function isPresent(value) {
  return value != null && String(value).trim() !== "";
}

function completedInvoiceFunding(order, payments) {
  const invoiceId = String(order.provider_invoice_id ?? "");
  if (!invoiceId) return null;
  const payCurrency = String(order.pay_currency).toLowerCase();
  const amountCents = Number(order.amount_cents);
  const invoicePayments = payments.filter((payment) => {
    if (!payment || String(payment.invoice_id ?? "") !== invoiceId) return false;
    if (String(payment.pay_currency ?? "").toLowerCase() !== payCurrency) return false;
    if (isPresent(payment.order_id) && String(payment.order_id) !== String(order.id)) return false;
    return true;
  });
  const roots = invoicePayments.filter((payment) => {
    const origin = String(payment.origin_type ?? "").trim().toLowerCase();
    return !isPresent(payment.parent_payment_id) && origin !== "repeated";
  });
  const basePayments = roots.filter((payment) =>
    dollarsToCents(payment.price_amount) === amountCents &&
    String(payment.price_currency ?? "").toLowerCase() === "usd" &&
    Number.isFinite(Number(payment.pay_amount)) && Number(payment.pay_amount) > 0
  );
  const fullPayment = basePayments.find((payment) => {
    const requiredCrypto = Number(payment.pay_amount);
    const actuallyPaid = Number(payment.actually_paid);
    const tolerance = Math.max(1e-12, requiredCrypto * 1e-9);
    return String(payment.payment_status ?? "").toLowerCase() === "finished" &&
      isPresent(payment.payment_id) &&
      Number.isFinite(actuallyPaid) &&
      actuallyPaid + tolerance >= requiredCrypto;
  });
  if (fullPayment) return { paymentId: String(fullPayment.payment_id) };

  const repeatedDeposit = invoicePayments.some((payment) => {
    const repeated = isPresent(payment.parent_payment_id) ||
      String(payment.origin_type ?? "").trim().toLowerCase() === "repeated";
    if (!repeated) return false;
    const status = String(payment.payment_status ?? "").toLowerCase();
    return ["partially_paid", "finished", "expired"].includes(status) || Number(payment.actually_paid) > 0;
  });
  const completedButShort = basePayments.some((payment) => String(payment.payment_status ?? "").toLowerCase() === "finished");
  if (repeatedDeposit || completedButShort || basePayments.length > 1) return { needsReview: true };
  return null;
}

async function completeReferralInTransaction(tx, inviteeUserId) {
  const referral = await one(
    tx,
    "SELECT id, referrer_user_id FROM referrals WHERE invitee_user_id = ? AND status = 'pending'",
    [inviteeUserId]
  );
  if (!referral) return;
  const claimed = await tx.execute({
    sql: "UPDATE referrals SET status = 'completed', completed_at = ? WHERE id = ? AND status = 'pending'",
    args: [nowIso(), referral.id],
  });
  if (Number(claimed.rowsAffected ?? 0) !== 1) return;
  await tx.execute({
    sql: `INSERT INTO referral_rewards (id, user_id, referral_id, percent, status)
          VALUES (?, ?, ?, 50, 'available')`,
    args: [crypto.randomUUID(), referral.referrer_user_id, referral.id],
  });
}

async function creditFinishedTopup(orderId, invoiceId, paymentId) {
  const tx = await db.transaction("write");
  try {
    const order = await one(tx, "SELECT * FROM crypto_topups WHERE id = ?", [orderId]);
    if (!order) throw new AccountError("topup_not_found", 404, "Top-up not found.");
    if (String(order.provider_invoice_id ?? "") !== String(invoiceId)) {
      throw new AccountError("payment_invoice_mismatch", 400, "Payment details do not match this top-up.");
    }
    if (order.status === "finished") {
      await tx.commit();
      return false;
    }

    const user = await one(tx, "SELECT credit_balance_cents FROM users WHERE id = ?", [order.user_id]);
    if (!user) throw new AccountError("account_not_found", 404, "Account not found.");
    const balanceAfter = Number(user.credit_balance_cents || 0) + Number(order.amount_cents);
    const paidAt = nowIso();
    await tx.execute({
      sql: "UPDATE users SET credit_balance_cents = ?, updated_at = ? WHERE id = ?",
      args: [balanceAfter, paidAt, order.user_id],
    });
    await tx.execute({
      sql: `INSERT INTO credit_ledger
              (id, user_id, entry_type, amount_cents, balance_after_cents, reference_type, reference_id)
            VALUES (?, ?, 'crypto_topup', ?, ?, 'crypto_topup', ?)`,
      args: [crypto.randomUUID(), order.user_id, order.amount_cents, balanceAfter, order.id],
    });
    await completeReferralInTransaction(tx, order.user_id);
    await tx.execute({
      sql: `UPDATE crypto_topups
               SET status = 'finished', provider_payment_status = 'finished',
                   provider_payment_id = ?, paid_at = ?, updated_at = ?
             WHERE id = ?`,
      args: [paymentId, paidAt, paidAt, order.id],
    });
    await tx.commit();
    return true;
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // The transaction may already have been rolled back or committed.
    }
    throw error;
  } finally {
    tx.close();
  }
}

async function markTopupNeedsReview(orderId) {
  await db.execute({
    sql: `UPDATE crypto_topups
             SET status = 'review', provider_payment_status = 'finished', updated_at = ?
           WHERE id = ? AND status != 'finished'`,
    args: [nowIso(), orderId],
  });
}

async function reconcileTopupById(orderId) {
  const order = await one(db, "SELECT * FROM crypto_topups WHERE id = ?", [orderId]);
  if (!order) throw new AccountError("topup_not_found", 404, "Top-up not found.");
  if (order.status === "finished") return { topup: publicTopup(order), credited: false };
  if (!isPresent(order.provider_invoice_id)) {
    throw new AccountError("payment_confirmation_pending", 409, "The provider invoice is not ready to verify yet.");
  }

  const payments = await providerPaymentsForInvoice(order.provider_invoice_id);
  const funding = completedInvoiceFunding(order, payments);
  if (!funding) return { topup: publicTopup(order), credited: false };
  if (funding.needsReview) {
    await markTopupNeedsReview(order.id);
    return { topup: await getCryptoTopup(order.user_id, order.id), credited: false, needsReview: true };
  }
  const credited = await creditFinishedTopup(order.id, order.provider_invoice_id, funding.paymentId);
  return { topup: await getCryptoTopup(order.user_id, order.id), credited };
}

export async function reconcileCryptoTopup(userId, topupId) {
  const order = await one(
    db,
    "SELECT id FROM crypto_topups WHERE id = ? AND user_id = ?",
    [topupId, userId]
  );
  if (!order) throw new AccountError("topup_not_found", 404, "Top-up not found.");
  return reconcileTopupById(order.id);
}

export async function reconcilePendingCryptoTopups() {
  const counts = { checked: 0, credited: 0, needsReview: 0, failed: 0 };
  if (!cryptoBillingConfigured()) return counts;

  const now = Date.now();
  const dueBefore = new Date(now - CRYPTO_TOPUP_RECONCILE_INTERVAL_MS).toISOString();
  const checkedAt = new Date(now).toISOString();
  const due = await db.execute({
    sql: `SELECT id FROM crypto_topups
           WHERE status IN ('pending', 'expired')
             AND provider_invoice_id IS NOT NULL
             AND provider_invoice_id != ''
             AND (last_reconciled_at IS NULL OR last_reconciled_at <= ?)
           ORDER BY (last_reconciled_at IS NOT NULL), last_reconciled_at, created_at
           LIMIT ?`,
    args: [dueBefore, CRYPTO_TOPUP_RECONCILE_BATCH_SIZE],
  });

  for (const row of due.rows) {
    // The persisted claim prevents overlapping workers from repeatedly polling
    // the same invoice. A crash or provider error makes it eligible next minute.
    const claimed = await db.execute({
      sql: `UPDATE crypto_topups SET last_reconciled_at = ?
             WHERE id = ?
               AND status IN ('pending', 'expired')
               AND (last_reconciled_at IS NULL OR last_reconciled_at <= ?)`,
      args: [checkedAt, row.id, dueBefore],
    });
    if (Number(claimed.rowsAffected ?? 0) !== 1) continue;
    counts.checked += 1;

    try {
      const result = await reconcileTopupById(String(row.id));
      if (result.credited) counts.credited += 1;
      if (result.needsReview) counts.needsReview += 1;
    } catch (error) {
      counts.failed += 1;
      console.error(
        "crypto top-up background reconciliation failed:",
        error?.code || error?.name || "provider error"
      );
    }
  }

  return counts;
}

export async function applyCryptoIpn(payload, signature) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || !ipnSignatureIsValid(payload, signature)) {
    throw new AccountError("invalid_payment_notification", 401, "Payment notification could not be verified.");
  }

  const orderId = String(payload.order_id ?? "").trim();
  const paymentStatus = String(payload.payment_status ?? "").trim().toLowerCase();
  if (!orderId || !paymentStatus) {
    throw new AccountError("invalid_payment_notification", 400, "Payment notification is incomplete.");
  }

  const order = await one(db, "SELECT * FROM crypto_topups WHERE id = ?", [orderId]);
  if (!order) throw new AccountError("topup_not_found", 404, "Top-up not found.");
  const expectedInvoiceId = order.provider_invoice_id == null ? "" : String(order.provider_invoice_id);
  const receivedInvoiceId = payload.invoice_id == null ? "" : String(payload.invoice_id);
  if (!expectedInvoiceId && order.status === "creating") {
    throw new AccountError("payment_confirmation_pending", 503, "The invoice is still being registered. The payment notification can be retried.");
  }
  if (receivedInvoiceId && expectedInvoiceId && receivedInvoiceId !== expectedInvoiceId) {
    throw new AccountError("payment_invoice_mismatch", 400, "Payment details do not match this top-up.");
  }

  if (paymentStatus === "finished") {
    if (
      dollarsToCents(payload.price_amount) !== Number(order.amount_cents) ||
      String(payload.price_currency ?? "").toLowerCase() !== "usd" ||
      String(payload.pay_currency ?? "").toLowerCase() !== String(order.pay_currency).toLowerCase() ||
      !receivedInvoiceId ||
      !expectedInvoiceId ||
      receivedInvoiceId !== expectedInvoiceId
    ) {
      throw new AccountError("payment_amount_mismatch", 400, "Payment details do not match this top-up.");
    }

    const result = await reconcileTopupById(order.id);
    if (result.needsReview) return { ok: true, needsReview: true };
    if (!result.credited && result.topup.status !== "finished") {
      throw new AccountError("payment_reconciliation_pending", 503, "The completed payment is not available for account verification yet.");
    }
    return { ok: true };
  }

  const tx = await db.transaction("write");
  try {
    const current = await one(tx, "SELECT status FROM crypto_topups WHERE id = ?", [orderId]);
    if (!current) throw new AccountError("topup_not_found", 404, "Top-up not found.");
    if (current.status !== "finished") {
      await tx.execute({
        sql: `UPDATE crypto_topups
                 SET provider_payment_status = ?,
                     status = CASE WHEN ? IN ('expired', 'failed') THEN ? ELSE status END,
                     updated_at = ?
               WHERE id = ?`,
        args: [paymentStatus.slice(0, 40), paymentStatus, paymentStatus, nowIso(), orderId],
      });
    }
    await tx.commit();
    return { ok: true };
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // The transaction may already have been rolled back or committed.
    }
    throw error;
  } finally {
    tx.close();
  }
}
