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
