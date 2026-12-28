import test from "node:test";
import assert from "node:assert/strict";
import { getClientIp, lookupIp, normalizeIp } from "../src/geoip.js";

test("client IP normalization handles IPv4-mapped and bracketed addresses", () => {
  assert.equal(normalizeIp("::ffff:127.0.0.1"), "127.0.0.1");
  assert.equal(normalizeIp("[::1]"), "::1");
  assert.equal(getClientIp({ ip: "::ffff:127.0.0.1", headers: { "x-forwarded-for": "1.2.3.4" } }), "127.0.0.1");
});

test("private and loopback addresses never call the external geo API", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("should not be called");
  };
  try {
    for (const ip of ["127.0.0.1", "::1", "::ffff:127.0.0.1", "10.0.0.5", "192.168.1.20", "172.16.0.4", "fe80::1"]) {
      const result = await lookupIp(ip);
      assert.equal(result.country, null);
      assert.equal(result.isProxy, false);
    }
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("public geo lookups are cached", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(
      JSON.stringify({ status: "success", country: "Testland", regionName: "R", city: "C", isp: "ISP", proxy: true, hosting: false }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  try {
    const first = await lookupIp("203.0.113.9");
    const second = await lookupIp("203.0.113.9");
    assert.equal(calls, 1);
    assert.equal(first.country, "Testland");
    assert.equal(first.isProxy, true);
    assert.deepEqual(second, first);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
