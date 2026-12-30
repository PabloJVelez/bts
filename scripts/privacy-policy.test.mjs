import assert from "node:assert/strict";
import { test } from "node:test";
import { adDecision, choiceDays, choiceRecord, permitsMeasurement } from "../app/lib/privacy-policy.js";
import { regionalConfig, requestPolicy } from "../app/lib/privacy-region.server.js";

const key = "b".repeat(64);
const edge = { "cf-ipcountry": "US", "cf-region-code": "TX", "x-bts-edge-auth": key };
const fixture = {
  META_PRIVACY_MODE: "regional", META_DEFAULT_POLICY: "opt-in",
  META_OPT_OUT_REGIONS: "US-TX, US-NY", META_PRIVACY_EDGE_KEY: key,
};
const strict = { gpc: false, regional: false };
const regional = { gpc: false, regional: true };
const blocked = { gpc: true, regional: false };
const now = 1_800_000_000_000;
const allow = "bts_ads=" + choiceRecord(true, now);
const deny = "bts_ads=" + choiceRecord(false, now);

test("opt-in is the default, including regional mode with no approved regions", () => {
  for (const config of [
    {}, { ...fixture, META_PRIVACY_MODE: "opt-in" }, { META_PRIVACY_MODE: "regional" },
    { META_PRIVACY_MODE: "regional", META_OPT_OUT_REGIONS: " " },
  ]) {
    assert.deepEqual(regionalConfig(config), { issues: [], approved: [] });
    assert.deepEqual(requestPolicy(new Headers(edge), config), strict);
  }
  assert.equal(adDecision(strict, ""), "pending");
  assert.equal(permitsMeasurement("pending"), false);
  assert.equal(permitsMeasurement(undefined), false);
});

test("only an exact approved subdivision with a trusted edge gets the two-boolean regional policy", () => {
  assert.deepEqual(regionalConfig({ ...fixture, META_OPT_OUT_REGIONS: "US-TX, US-TX" }).approved, ["US-TX"]);
  for (const state of ["TX", "NY"]) {
    const policy = requestPolicy(new Headers({ ...edge, "cf-region-code": state }), fixture);
    assert.deepEqual(policy, regional);
    assert.equal(adDecision(policy, "unrelated=cookie"), "regional");
    assert.equal(permitsMeasurement("regional"), true);
  }
  for (const overrides of [
    { "cf-ipcountry": "CA" }, { "cf-ipcountry": "" }, { "cf-ipcountry": "US, CA" },
    { "cf-region-code": "" }, { "cf-region-code": "tx" }, { "cf-region-code": "TX, NY" },
    { "cf-region-code": "WA" }, { "cf-region-code": "US-TX" },
    { "x-bts-edge-auth": "" }, { "x-bts-edge-auth": "f".repeat(64) }, { "x-bts-edge-auth": key + ", " + key },
  ]) assert.deepEqual(requestPolicy(new Headers({ ...edge, ...overrides }), fixture), strict);
  assert.deepEqual(requestPolicy(new Headers(), fixture), strict);
  assert.deepEqual(requestPolicy(new Headers({ "cf-ipcountry": "US", "cf-region-code": "TX" }), fixture), strict);
});

test("a single unsafe setting disables the entire regional list", () => {
  for (const [name, value] of [
    ["META_PRIVACY_MODE", "opt-out"], ["META_DEFAULT_POLICY", "opt-out"],
    ["META_OPT_OUT_REGIONS", "US-TX,*"], ["META_OPT_OUT_REGIONS", "US-TX,US"],
    ["META_OPT_OUT_REGIONS", "US-TX,US-ZZ"], ["META_OPT_OUT_REGIONS", "US-TX,"],
    ["META_OPT_OUT_REGIONS", "US-TX,GB-ENG"], ["META_PRIVACY_EDGE_KEY", ""], ["META_PRIVACY_EDGE_KEY", "x".repeat(64)],
  ]) {
    const config = { ...fixture, [name]: value };
    assert.deepEqual(regionalConfig(config), { issues: [name], approved: [] });
    assert.deepEqual(requestPolicy(new Headers(edge), config), strict);
  }
});

test("explicit choices override either default and preserve existing v1 choices", () => {
  assert.equal(allow, "bts_ads=v2.allow." + now);
  assert.equal(deny, "bts_ads=v2.deny." + now);
  for (const policy of [strict, regional]) {
    for (const cookies of [allow, "bts_ads_v1=allow", "other=yes; " + allow + "; foo=bar"]) {
      assert.equal(adDecision(policy, cookies, now), "allow");
    }
    for (const cookies of [deny, "bts_ads_v1=deny"]) assert.equal(adDecision(policy, cookies, now), "deny");
  }
  assert.equal(permitsMeasurement("allow"), true);
  assert.equal(permitsMeasurement("deny"), false);
});

test("conflicting, malformed and expired records cannot fall through to regional measurement", () => {
  for (const bad of [
    allow + "; " + deny, allow + "; bts_ads_v1=deny", "bts_ads_v1=allow; " + deny,
    "bts_ads_v1=", "bts_ads=", "bts_ads=allow", allow + ".extra", allow.replace("v2", "v3"),
    "bts_ads=v2.allow.not-a-date", "bts_ads=" + choiceRecord(true, now + 60_001),
    "bts_ads=" + choiceRecord(true, now - choiceDays * 86_400_000),
  ]) assert.equal(adDecision(regional, bad, now), "deny");
});

test("the HTTP privacy signal wins over the edge and every saved choice", () => {
  for (const signal of ["1", "1, 0", "invalid"]) {
    const policy = requestPolicy(new Headers({ ...edge, "sec-gpc": signal }), fixture);
    assert.deepEqual(policy, blocked);
    for (const cookies of [allow, deny, "", "bts_ads_v1=allow"]) {
      assert.equal(adDecision(policy, cookies, now), "gpc");
    }
  }
  assert.equal(permitsMeasurement("gpc"), false);
  assert.deepEqual(requestPolicy(new Headers({ ...edge, "sec-gpc": "0" }), fixture), regional);
});
