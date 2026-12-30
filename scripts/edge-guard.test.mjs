// Actual Express middleware, synthetic requests only. No Cloudflare or provider credentials.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import express from "express";
import { originProof, locationProof } from "../edge/privacy-worker.mjs";
import { requireEdge, regionalConfig } from "../app/lib/privacy-region.server.js";
const key = "c".repeat(64);
const site = "https://behindthesaute.com";

test("enforcing origin checks always requires a valid runtime key", () => {
  assert.deepEqual(regionalConfig({ BTS_REQUIRE_EDGE: "true" }).issues, ["META_PRIVACY_EDGE_KEY"]);
  assert.deepEqual(regionalConfig({ BTS_REQUIRE_EDGE: "1" }).issues, ["BTS_REQUIRE_EDGE"]);
  assert.deepEqual(regionalConfig({ BTS_REQUIRE_EDGE: "true", META_PRIVACY_EDGE_KEY: key }).approved, []);
});

test("signed origin transport stays independent of ad consent and geography", async t => {
  Object.assign(process.env, {
    BTS_REQUIRE_EDGE: "true", META_PRIVACY_EDGE_KEY: key, META_OPT_OUT_REGIONS: "", META_PRIVACY_MODE: "opt-in",
  });
  const app = express();
  app.use((req, _res, next) => { req.headers.host = req.headers["test-host"] ?? "behindthesaute.com"; next(); });
  app.use(requireEdge);
  app.all("*", (req, res) => res.status(req.headers["x-bts-origin"] ? 500 : 204).end());
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const dest = "http://127.0.0.1:" + server.address().port;
  const send = (headers = {}, path = "/", method = "GET") => fetch(dest + path, { headers, method });
  const proof = await originProof(new Request(site), key);
  const ok = { "x-bts-origin": proof };
  assert.equal((await send(ok)).status, 204);
  assert.equal((await send(ok, "/", "HEAD")).status, 204);
  for (const args of [
    [], [{ "x-bts-origin": "untrusted" }], [ok, "/privacy"], [ok, "/", "POST"],
    [{ ...ok, "test-host": "other.example" }], [{ "x-bts-origin": await originProof(new Request(site), key, Date.now() - 60000) }],
    [{ "x-bts-origin": await originProof(new Request(site), "b".repeat(64)) }],
  ]) {
    const r = await send(...args);
    assert.equal(r.status, 403);
    assert.match(r.headers.get("cache-control"), /no-store/);
  }
  for (const [method, path] of [["GET", "/"], ["GET", "/_root.data"], ["POST", "/api/meta-events"], ["GET", "/videos/demo.mp4"]]) {
    for (const gpc of [true, false]) {
      const headers = gpc ? { "sec-gpc": "1" } : {};
      const req = Object.assign(new Request(site + path, { headers, method }), { cf: { country: "US", regionCode: "TX" } });
      headers["x-bts-origin"] = await originProof(req, key);
      const geo = await locationProof(req, key);
      if (geo) headers["x-bts-geo"] = geo;
      const nonce = "f".repeat(32);
      headers["x-bts-probe"] = nonce;
      const r = await send(headers, path, method);
      assert.equal(r.status, 204);
      if (path.startsWith("/videos")) assert.equal(r.headers.get("x-bts-receipt"), null);
      else {
        const message = ["probe-v1", nonce, method, path, gpc ? "none" : "state", gpc, false].join("\n");
        assert.equal(r.headers.get("x-bts-receipt"), createHmac("sha256", Buffer.from(key, "hex")).update(message).digest("hex"));
      }
    }
  }
  process.env.BTS_REQUIRE_EDGE = "false";
  assert.equal((await send()).status, 204);
  const probe = { "x-bts-probe": "f".repeat(32) };
  assert.equal((await send(probe)).headers.get("x-bts-receipt"), null);
  assert.match((await send({ ...ok, ...probe })).headers.get("x-bts-receipt"), /^[a-f0-9]{64}$/);
});
