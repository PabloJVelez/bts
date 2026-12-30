// Exercise the runtime check offline, without inheriting any real credentials.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const preflight = fileURLToPath(new URL("./meta-preflight.mjs", import.meta.url));
const fixture = {
  META_SITE_ORIGIN: "https://behindthesaute.com",
  META_PIXEL_ID: process.env.META_PIXEL_ID,
  CALENDLY_BTS_EVENT_TYPE_ID: process.env.CALENDLY_BTS_EVENT_TYPE_ID,
  CALENDLY_API_TOKEN: "synthetic-calendar",
  META_CAPI_TOKEN: "synthetic-meta",
};

function check(overrides) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [preflight], {
    env: { ...fixture, ...overrides }, encoding: "utf8",
  });
  assert.doesNotMatch(stdout + stderr, /synthetic|TEST123/);
  return { status, stdout, stderr };
}

test("the public checkout alone cannot pass the production check", () => {
  const result = check({ META_MEASUREMENT_ENABLED: "true", META_PIXEL_ID: "", CALENDLY_BTS_EVENT_TYPE_ID: "" });
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), "Check runtime configuration: META_PIXEL_ID, CALENDLY_BTS_EVENT_TYPE_ID");
});

const pinned = Boolean(fixture.META_PIXEL_ID && fixture.CALENDLY_BTS_EVENT_TYPE_ID);
test("valid settings stay off until explicitly enabled", {
  skip: !pinned && "Supply the two approved destination IDs to check the positive path",
}, () => {
  for (const flag of [undefined, "false", "true"]) {
    const result = check({ META_MEASUREMENT_ENABLED: flag });
    assert.equal(result.status, 0);
    assert.match(result.stdout, flag === "true" ? /measurement is enabled/ : /measurement is off/);
  }
});

test("preflight rejects the wrong destination, invalid flags, missing secrets and test mode by name", () => {
  for (const [key, value] of [
    ["META_SITE_ORIGIN", "https://preview.example"], ["META_SITE_ORIGIN", "http://127.0.0.1:3000"],
    ["META_PIXEL_ID", "123456789012345"], ["CALENDLY_BTS_EVENT_TYPE_ID", "00bb37ea-de4c-4caf-b21a-4f386f73401e"],
    ["CALENDLY_API_TOKEN", ""], ["META_CAPI_TOKEN", " "], ["META_CAPI_TOKEN", "$META_CAPI_TOKEN"],
    ["META_MEASUREMENT_ENABLED", "yes"], ["META_TEST_EVENT_CODE", "TEST123"],
  ]) {
    const result = check({ META_MEASUREMENT_ENABLED: "true", [key]: value });
    assert.equal(result.status, 1);
    const failures = result.stderr.trim().replace("Check runtime configuration: ", "").split(", ");
    assert.ok(failures.includes(key));
    if (pinned) assert.deepEqual(failures, [key]);
  }
});

test("preflight rejects unsafe regional configuration without printing keys or locations", () => {
  for (const [key, value] of [
    ["META_PRIVACY_MODE", "automatic"], ["META_DEFAULT_POLICY", "opt-out"],
    ["META_OPT_OUT_REGIONS", "US-TX,*"], ["META_PRIVACY_EDGE_KEY", "synthetic-secret"],
  ]) {
    const result = check({
      META_PRIVACY_MODE: "regional", META_OPT_OUT_REGIONS: "US-TX", META_PRIVACY_EDGE_KEY: "b".repeat(64),
      [key]: value,
    });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(key));
    assert.doesNotMatch(result.stdout + result.stderr, /b{64}|US-TX/);
  }
});

test("preflight rejects ambiguous invitations without disclosing a location or key", () => {
  const invite = { META_SIMPLE_CHOICE_REGIONS: "US-TX,US-MN,US-NE", META_PRIVACY_EDGE_KEY: "b".repeat(64), BTS_REQUIRE_EDGE: "true" };
  for (const delta of [
    { META_SIMPLE_CHOICE_REGIONS: "US" }, { META_SIMPLE_CHOICE_REGIONS: "*" },
    { META_SIMPLE_CHOICE_REGIONS: "US-CA" }, { META_SIMPLE_CHOICE_REGIONS: "US-TX,US-MN,US-CA" },
    { META_SIMPLE_CHOICE_REGIONS: "US-NE," }, { META_SIMPLE_CHOICE_REGIONS: "us-mn" },
    { BTS_REQUIRE_EDGE: "false" }, { META_PRIVACY_EDGE_KEY: "" },
    { META_PRIVACY_MODE: "regional" }, { META_OPT_OUT_REGIONS: "US-TX" },
  ]) {
    const result = check({ ...invite, ...delta });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /META_SIMPLE_CHOICE_REGIONS/);
    assert.doesNotMatch(result.stdout + result.stderr, /b{64}|US-/);
  }
  const valid = check(invite);
  assert.doesNotMatch(valid.stderr, /META_SIMPLE_CHOICE_REGIONS/);
  if (pinned) {
    assert.equal(valid.status, 0);
    assert.match(valid.stdout, /Simplified first-choice entries: 3/);
    assert.match(valid.stdout, /Regional default-on entries: 0/);
    assert.doesNotMatch(valid.stdout, /b{64}|US-/);
  }
});

test("preflight distinguishes an empty rollout from approved test fixtures", {
  skip: !pinned && "Supply the two approved destination IDs to check the positive path",
}, () => {
  for (const regions of ["", "US-TX"]) {
    const result = check({
      META_PRIVACY_MODE: "regional", META_DEFAULT_POLICY: "opt-in", META_OPT_OUT_REGIONS: regions,
      META_PRIVACY_EDGE_KEY: regions ? "b".repeat(64) : "",
    });
    assert.equal(result.status, 0);
    assert.ok(result.stdout.includes("Regional default-on entries: " + (regions ? 1 : 0)));
    assert.match(result.stdout, /Simplified first-choice entries: 0/);
    assert.doesNotMatch(result.stdout + result.stderr, /b{64}|US-TX/);
  }
});
