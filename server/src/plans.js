/**
 * Plan catalog and entitlements. Kept free of database/environment access so
 * both the API and the tests can use it directly.
 *
 * Mode names match the six canonical GhostFrame tiers. CPU tiers stay
 * available on every plan because they are being phased out, not removed.
 */

const CPU_MODES = ["cpu_fast", "cpu_normal", "cpu_slow"];
const ALL_MODES = [...CPU_MODES, "gpu_fast", "gpu_normal", "gpu_slow"];

export const PLANS = Object.freeze({
  free: Object.freeze({
    id: "free",
    name: "Free",
    priceMonthly: 0,
    monthlyLimit: 30,
    dailyLimit: null,
    modes: Object.freeze([...CPU_MODES, "gpu_fast"]),
    regenerate: false,
    teamSeats: 1,
    summary: "30 image generations a month, every CPU mode and GPU Fast.",
  }),
  premium: Object.freeze({
    id: "premium",
    name: "Premium",
    priceMonthly: 14.99,
    monthlyLimit: 150,
    dailyLimit: 5,
    modes: Object.freeze([...CPU_MODES, "gpu_fast", "gpu_normal"]),
    regenerate: true,
    teamSeats: 1,
    summary: "5 generations a day (150 a month), regeneration and every mode up to GPU Normal.",
  }),
  max: Object.freeze({
    id: "max",
    name: "Max",
    priceMonthly: 99.99,
    monthlyLimit: null,
    dailyLimit: null,
    modes: Object.freeze([...ALL_MODES]),
    regenerate: true,
    teamSeats: 5,
    summary: "Unlimited generations, every mode including GPU Slow, and a team of up to 5 seats.",
  }),
});

export const PLAN_ORDER = Object.freeze(["free", "premium", "max"]);

/** Entitlements for a plan id (safe copy, never mutated). */
export function entitlementsFor(planId) {
  const plan = PLANS[planId] ?? PLANS.free;
  return {
    modes: [...plan.modes],
    regenerate: plan.regenerate,
    monthlyLimit: plan.monthlyLimit,
    dailyLimit: plan.dailyLimit,
    teamSeats: plan.teamSeats,
  };
}
export const MODE_ORDER = Object.freeze([...ALL_MODES]);

/** Legacy CLI names mapped to the six canonical modes (same table as the desktop app). */
const MODE_ALIASES = {
  auto: "cpu_normal",
  fast: "cpu_fast",
  balanced: "cpu_normal",
  strong: "cpu_normal",
  ultra: "cpu_slow",
  best: "cpu_slow",
  max: "cpu_slow",
  deepai: "cpu_slow",
  humanize: "cpu_slow",
  apex: "cpu_slow",
  legacy_strong: "cpu_slow",
  gpu_bypass: "gpu_normal",
  gpu_strong: "gpu_slow",
  gpu_best: "gpu_slow",
  gpu_synthid: "gpu_fast",
  forge: "gpu_slow",
  forge_synthid: "gpu_slow",
};

export function normalizeMode(raw) {
  const value = String(raw ?? "").trim().toLowerCase();
  if (ALL_MODES.includes(value)) return value;
  return MODE_ALIASES[value] ?? null;
}

/** Cheapest plan that unlocks a mode (used in upgrade messages). */
export function minimumPlanForMode(mode) {
  const canonical = normalizeMode(mode);
  if (!canonical) return "max";
  for (const id of PLAN_ORDER) {
    if (PLANS[id].modes.includes(canonical)) return id;
  }
  return "max";
}

export function minimumPlanFor(feature) {
  if (feature === "regenerate") return "premium";
  if (feature === "team") return "max";
  return "max";
}

/** Plain object form for API responses. */
export function publicPlans() {
  return PLAN_ORDER.map((id) => {
    const p = PLANS[id];
    return {
      id: p.id,
      name: p.name,
      priceMonthly: p.priceMonthly,
      monthlyLimit: p.monthlyLimit,
      dailyLimit: p.dailyLimit,
      modes: [...p.modes],
      regenerate: p.regenerate,
      teamSeats: p.teamSeats,
      summary: p.summary,
    };
  });
}

export { ALL_MODES, CPU_MODES };
