import assert from "node:assert/strict";
import { test } from "node:test";
import worker, { locationProof } from "../edge/privacy-worker.mjs";
import { adDecision, choiceDays, choiceRecord, permitsMeasurement } from "../app/lib/privacy-policy.js";
import { privacyPresentation, regionalConfig, requestPolicy } from "../app/lib/privacy-region.server.js";

const key = "b".repeat(64);
const site = "https://behindthesaute.com";
const cf = { country: "US", regionCode: "TX" };
const fixture = {
  META_PRIVACY_MODE: "regional", META_DEFAULT_POLICY: "opt-in",
  META_OPT_OUT_REGIONS: "US-TX, US-NY", META_PRIVACY_EDGE_KEY: key,
};
const strict = { gpc: false, regional: false };
const regional = { gpc: false, regional: true };
const blocked = { gpc: true, regional: false };
const now = 1_800_000_000_000;
const request = (headers = {}, path = "/", method = "GET", origin = site) => new Request(origin + path, { headers, method });
const signed = (info = cf, secret = key, req = request()) => locationProof(Object.assign(req, { cf: info }), secret, now);
const proof = await signed();
assert.ok(proof);
const edge = { "x-bts-geo": proof };
const allow = "bts_ads=" + choiceRecord(true, now);
const deny = "bts_ads=" + choiceRecord(false, now);

test("opt-in is the default, including regional mode with no approved regions", () => {
  for (const config of [
    {}, { ...fixture, META_PRIVACY_MODE: "opt-in" }, { META_PRIVACY_MODE: "regional" },
    { META_PRIVACY_MODE: "regional", META_OPT_OUT_REGIONS: " " },
  ]) {
    assert.deepEqual(regionalConfig(config), { issues: [], approved: [] });
    assert.deepEqual(requestPolicy(request(edge), config, now), strict);
  }
  assert.equal(adDecision(strict, ""), "pending");
  assert.equal(permitsMeasurement("pending"), false);
  assert.equal(permitsMeasurement(undefined), false);
});

test("the Texas invitation requires a verified location and never grants permission", async () => {
  const preview = {
    META_SIMPLE_CHOICE_REGIONS: "US-TX", META_PRIVACY_EDGE_KEY: key, BTS_REQUIRE_EDGE: "true",
  };
  assert.deepEqual(privacyPresentation(request(edge), preview, now), { policy: strict, simpleChoice: true });
  for (const req of [
    request(), request({ "cf-region-code": "TX" }), request(edge, "/privacy"),
    request({ "x-bts-geo": await signed({ ...cf, regionCode: "CA" }) }),
    request({ "x-bts-geo": await signed(cf, "c".repeat(64)) }),
  ]) assert.deepEqual(privacyPresentation(req, preview, now), { policy: strict, simpleChoice: false });
  assert.equal(privacyPresentation(request(edge), preview, now + 31000).simpleChoice, false);
  for (const delta of [
    ...[undefined, "", "US", "*", "US-CA", "US-TX,US-CA"].map(META_SIMPLE_CHOICE_REGIONS => ({ META_SIMPLE_CHOICE_REGIONS })),
    { BTS_REQUIRE_EDGE: "false" }, { META_PRIVACY_MODE: "regional" }, { META_DEFAULT_POLICY: "on" },
    { META_OPT_OUT_REGIONS: "US-TX" },
  ]) assert.deepEqual(privacyPresentation(request(edge), { ...preview, ...delta }, now), { policy: strict, simpleChoice: false });
  assert.deepEqual(privacyPresentation(request({ ...edge, "sec-gpc": "1" }), preview, now), { policy: blocked, simpleChoice: false });
  assert.deepEqual(privacyPresentation(request(edge), { ...preview, ...fixture }, now), { policy: regional, simpleChoice: false });
});

test("default-on and layout lists are independent across every state and DC", async () => {
  const regions = ("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT " +
    "NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WI WV WY").split(" ");
  assert.equal(new Set(regions).size, 51);
  const base = { BTS_REQUIRE_EDGE: "true", META_PRIVACY_EDGE_KEY: key };
  for (const regionCode of regions) {
    const header = await signed({ ...cf, regionCode });
    assert.ok(header, regionCode);
    const req = request({ "x-bts-geo": header });
    const settings = { ...base, META_PRIVACY_MODE: "regional", META_OPT_OUT_REGIONS: "US-TX,US-MN,US-NE" };
    const eligible = ["TX", "MN", "NE"].includes(regionCode);
    for (const event of [req, request({}, "/api/meta-events", "POST")]) {
      if (event !== req) event.headers.set("x-bts-geo", await signed({ ...cf, regionCode }, key, event));
      const view = privacyPresentation(event, settings, now);
      assert.deepEqual(view, { policy: eligible ? regional : strict, simpleChoice: false }, regionCode);
      assert.equal(adDecision(view.policy, "", now), eligible ? "regional" : "pending");
      assert.equal(adDecision(view.policy, deny, now), "deny");
      const gpc = new Request(event);
      gpc.headers.set("sec-gpc", "1");
      assert.equal(adDecision(requestPolicy(gpc, settings, now), allow, now), "gpc");
    }
    for (const flag of ["", "US-TX", "US-MN", "US-NE", "US-MN,US-TX", "US-TX,US-NE", "US-MN,US-NE", "US-TX,US-MN,US-NE"]) {
      const view = privacyPresentation(req, { ...base, META_SIMPLE_CHOICE_REGIONS: flag }, now);
      assert.deepEqual(view, { policy: strict, simpleChoice: flag.split(",").includes("US-" + regionCode) }, regionCode);
      assert.equal(adDecision(view.policy, ""), "pending");
      assert.equal(adDecision(view.policy, deny, now), "deny");
      assert.equal(adDecision(view.policy, allow, now), "allow");
    }
  }
});

test("only a signed, approved state enables the two-boolean regional decision", async () => {
  assert.deepEqual(regionalConfig({ ...fixture, META_OPT_OUT_REGIONS: "US-TX, US-TX" }).approved, ["US-TX"]);
  for (const regionCode of ["TX", "NY", "WA"]) {
    const header = await signed({ ...cf, regionCode });
    assert.ok(header);
    assert.deepEqual(requestPolicy(request({ "x-bts-geo": header }), fixture, now), regionCode === "WA" ? strict : regional);
  }
  assert.equal(adDecision(regional, "unrelated=cookie"), "regional");
  assert.equal(permitsMeasurement("regional"), true);
  assert.deepEqual(requestPolicy(request(edge, "/", "GET", "http://behindthesaute.com"), fixture, now), regional);
  assert.deepEqual(requestPolicy(request(edge, "/", "GET", "https://other.example"), fixture, now), strict);
});

test("untrusted, stale, conflicting or misplaced location data cannot turn on ads", async () => {
  const oldHeaders = { "cf-ipcountry": "US", "cf-region-code": "TX", "x-bts-edge-auth": key };
  for (const candidate of [
    request(), request(oldHeaders), request({ "x-bts-geo": proof + ", " + proof }),
    request({ "x-bts-geo": proof.replace("US-TX", "US-NY") }),
    request({ "x-bts-geo": await signed(cf, "a".repeat(64)) }),
    request(edge, "/privacy"), request(edge, "/api/meta-events", "POST"), request(edge, "/", "POST"),
  ]) assert.deepEqual(requestPolicy(candidate, fixture, now), strict);
  for (const delta of [-6000, 31000]) assert.deepEqual(requestPolicy(request(edge), fixture, now + delta), strict);
  assert.deepEqual(requestPolicy(request(edge), fixture, now + 30000), regional);
});

test("the Worker ignores caller headers and signs only the intended HTTPS routes and US metadata", async () => {
  for (const data of [
    {}, { ...cf, country: "CA" }, { ...cf, isEUCountry: "1" }, { ...cf, regionCode: "TX, NY" },
    { ...cf, regionCode: "tx" }, { ...cf, regionCode: "US-TX" }, { ...cf, regionCode: null },
  ]) assert.equal(await signed(data), null);
  for (const req of [
    request({}, "/", "GET", "https://staging.behindthesaute.com"), request({}, "/", "GET", "http://behindthesaute.com"),
    request({}, "/assets/app.js"), request({}, "/api/meta-events"), request({ "sec-gpc": "1" }),
  ]) assert.equal(await signed(cf, key, req), null);
  for (const bad of ["", key.slice(1), "x".repeat(64)]) assert.equal(await signed(cf, bad), null);
  for (const [path, method] of [["/", "GET"], ["/_root.data", "GET"], ["/privacy", "GET"], ["/api/meta-events", "POST"]]) {
    const header = await signed(cf, key, request({ cookie: "private=test" }, path + "?utm_content=private", method));
    assert.match(header, /^v1\.US-TX\.\d{10}\.[0-9a-f]{64}$/);
    assert.equal(header.includes(key), false);
    assert.deepEqual(requestPolicy(request({ "x-bts-geo": header }, path, method), fixture, now), regional);
  }
});

test("the Worker strips spoofed inputs, preserves POST and GPC, never leaks proof on redirect", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async req => {
    calls.push(req);
    return new Response(null, { status: 302, headers: { location: "https://other.example/", "x-bts-geo": "echo", "x-bts-edge-auth": "echo" } });
  });
  for (const [location, signal, secret, result] of [
    [cf, null, key, regional], [cf, "1", key, blocked], [null, null, key, strict], [cf, null, undefined, strict],
  ]) {
    const headers = { "cf-ipcountry": "US", "cf-region-code": "TX", "x-bts-geo": proof, "x-bts-edge-auth": key };
    if (signal) headers["sec-gpc"] = signal;
    const req = new Request(site + "/api/meta-events", { method: "POST", headers, body: "{}" });
    const res = await worker.fetch(Object.assign(req, { cf: location }), { META_PRIVACY_EDGE_KEY: secret });
    const dest = calls.at(-1);
    assert.equal(res.status, 302);
    assert.equal(dest.redirect, "manual");
    assert.equal(await dest.text(), "{}");
    assert.equal(dest.headers.get("x-bts-edge-auth"), null);
    assert.equal(dest.headers.get("cf-region-code"), null);
    assert.equal(dest.headers.get("sec-gpc"), signal);
    assert.equal(res.headers.get("x-bts-geo"), null);
    assert.equal(res.headers.get("x-bts-edge-auth"), null);
    if (result !== regional) assert.equal(dest.headers.get("x-bts-geo"), null);
    assert.deepEqual(requestPolicy(dest, fixture), result);
  }
  assert.equal(calls.length, 4);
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
    assert.deepEqual(requestPolicy(request(edge), config, now), strict);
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
    const policy = requestPolicy(request({ ...edge, "sec-gpc": signal }), fixture, now);
    assert.deepEqual(policy, blocked);
    for (const cookies of [allow, deny, "", "bts_ads_v1=allow"]) {
      assert.equal(adDecision(policy, cookies, now), "gpc");
    }
  }
  assert.equal(permitsMeasurement("gpc"), false);
  assert.deepEqual(requestPolicy(request({ ...edge, "sec-gpc": "0" }), fixture, now), regional);
});
