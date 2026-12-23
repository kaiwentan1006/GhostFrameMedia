import "./env.js";
import { initSchema } from "./db.js";
import { processPlanRenewals } from "./accounts.js";
import { CRYPTO_TOPUP_RECONCILE_INTERVAL_MS, reconcilePendingCryptoTopups } from "./billing.js";
import { createApp } from "./app.js";

// A DB hiccup or bug in one request must never take the whole process (and
// every other visitor's tracking/admin access) down with it.
process.on("unhandledRejection", (err) => {
  console.error("unhandledRejection:", err);
});
process.on("uncaughtException", (err) => {
  console.error("uncaughtException:", err);
});

const PORT_VALUE = Number.parseInt(process.env.PORT ?? "", 10);
const PORT = Number.isFinite(PORT_VALUE) && PORT_VALUE > 0 ? PORT_VALUE : 8787;

const app = createApp();
await initSchema();
const renewPlans = () => {
  processPlanRenewals().catch((err) => console.error("plan renewal worker failed:", err));
};
renewPlans();
setInterval(renewPlans, 60_000).unref?.();
let reconcilingCryptoTopups = false;
const reconcileCryptoTopups = async () => {
  if (reconcilingCryptoTopups) return;
  reconcilingCryptoTopups = true;
  try {
    const result = await reconcilePendingCryptoTopups();
    if (result.checked > 0) {
      console.info(
        `crypto top-up reconciliation: checked=${result.checked} credited=${result.credited} review=${result.needsReview} failed=${result.failed}`
      );
    }
  } catch (err) {
    console.error("crypto top-up reconciliation worker failed:", err);
  } finally {
    reconcilingCryptoTopups = false;
  }
};
reconcileCryptoTopups();
setInterval(reconcileCryptoTopups, CRYPTO_TOPUP_RECONCILE_INTERVAL_MS).unref?.();
app.listen(PORT, () => {
  console.log(`ghostframe-admin-api listening on :${PORT}`);
});
