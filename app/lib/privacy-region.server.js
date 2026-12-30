import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "node:process";

// Supported identifiers, NOT an approval list. Countries and wildcards are never eligible.
const states = new Set((
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT " +
  "NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY"
).split(" ").map(code => "US-" + code));

export function regionalConfig(settings = env) {
  const issues = [];
  const mode = settings.META_PRIVACY_MODE ?? "opt-in";
  const raw = settings.META_OPT_OUT_REGIONS?.trim();
  const regions = raw ? [...new Set(raw.split(",").map(s => s.trim()))] : [];
  if (!["regional", "opt-in"].includes(mode)) issues.push("META_PRIVACY_MODE");
  if ((settings.META_DEFAULT_POLICY ?? "opt-in") !== "opt-in") issues.push("META_DEFAULT_POLICY");
  if (regions.some(region => !states.has(region))) issues.push("META_OPT_OUT_REGIONS");
  if (!["true", "false"].includes(settings.BTS_REQUIRE_EDGE ?? "false")) issues.push("BTS_REQUIRE_EDGE");
  if ((settings.BTS_REQUIRE_EDGE === "true" || (mode === "regional" && regions.length)) &&
      !/^[a-f0-9]{64}$/.test(settings.META_PRIVACY_EDGE_KEY ?? "")) {
    issues.push("META_PRIVACY_EDGE_KEY");
  }
  return { issues, approved: mode === "regional" && !issues.length ? regions : [] };
}

const site = "https://behindthesaute.com";
const mac = (secret, message) => createHmac("sha256", Buffer.from(secret, "hex")).update(message).digest();

function validProof(secret, method, path, prefix, timestamp, signature, now) {
  if (!/^[a-f0-9]{64}$/.test(secret || "")) return false;
  const age = Math.floor(now / 1000) - Number(timestamp);
  if (age < -5 || age > 30) return false;
  const expected = mac(secret, [site, method, path, prefix].join("\n"));
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

function verifiedRegion(request, settings, now) {
  const parts = /^(v1\.(US-[A-Z]{2})\.(\d{10}))\.([a-f0-9]{64})$/.exec(request.headers.get("x-bts-geo") || "");
  if (!parts || !states.has(parts[2])) return null;
  const url = new URL(request.url);
  // TLS terminates at the reverse proxy. Never use forwarded host or IP headers.
  if (url.host !== "behindthesaute.com" && !(url.origin === settings.META_SITE_ORIGIN && /^http:\/\/127\.0\.0\.1:\d+$/.test(url.origin))) return null;
  return validProof(settings.META_PRIVACY_EDGE_KEY, request.method, url.pathname, parts[1], parts[3], parts[4], now) ? parts[2] : null;
}

/** @param {Request} request */
export function requestPolicy(request, settings = env, now = Date.now()) {
  const signal = request.headers.get("sec-gpc");
  if (signal !== null && signal !== "0") return { gpc: true, regional: false };
  const { approved } = regionalConfig(settings);
  const state = approved.length ? verifiedRegion(request, settings, now) : null;
  return { gpc: false, regional: !!state && approved.includes(state) };
}

// UI only, never an input to the Pixel, scheduler or event relay. No wildcard
// or country defaults. Do not simplify the controls in default-on mode.
const supportedLayouts = new Set(["US-TX", "US-MN", "US-NE"]);

export function simpleChoiceRegions(settings = env) {
  const raw = settings.META_SIMPLE_CHOICE_REGIONS;
  if (!raw || settings.BTS_REQUIRE_EDGE !== "true" ||
      (settings.META_PRIVACY_MODE ?? "opt-in") !== "opt-in" || settings.META_OPT_OUT_REGIONS?.trim() ||
      regionalConfig(settings).issues.length) return [];
  const regions = raw.split(",").map(code => code.trim());
  // Reject the whole list on a typo, unknown jurisdiction or empty entry.
  return regions.every(code => supportedLayouts.has(code)) ? [...new Set(regions)] : [];
}

/** @param {Request} request */
export function privacyPresentation(request, settings = env, now = Date.now()) {
  const policy = requestPolicy(request, settings, now);
  const regions = simpleChoiceRegions(settings);
  const region = !policy.gpc && regions.length ? verifiedRegion(request, settings, now) : null;
  const simpleChoice = !!region && regions.includes(region);
  return { policy, simpleChoice };
}

// Runs before static files and the router. A valid signature authenticates the
// proxy, not the visitor. Clients and non-US visitors never need an ad cookie.
export function requireEdge(req, res, next) {
  // Stage a key first, verify end-to-end with a probe, then require it.
  const required = env.BTS_REQUIRE_EDGE !== undefined && env.BTS_REQUIRE_EDGE !== "false";
  const nonce = req.headers["x-bts-probe"];
  const probe = /^[a-f0-9]{32}$/.test(nonce || "");
  if (!required && !probe) return next();
  const now = Date.now();
  const key = env.META_PRIVACY_EDGE_KEY;
  const match = /^(origin-v1\.(\d{10}))\.([a-f0-9]{64})$/.exec(req.headers["x-bts-origin"] || "");
  const method = req.method === "HEAD" ? "GET" : req.method;
  let url;
  try { url = new URL(site + req.originalUrl); } catch { /* Reject invalid URLs below. */ }
  if ((required && env.BTS_REQUIRE_EDGE !== "true") || !url || url.origin !== site || req.headers.host !== "behindthesaute.com" ||
      !match || !validProof(key, method, url.pathname, match[1], match[2], match[3], now)) {
    if (!required) return next();
    return res.status(403).set("Cache-Control", "private, no-store").end();
  }
  delete req.headers["x-bts-origin"];
  // Production smoke tests can verify a real edge round trip with an ephemeral
  // challenge. Only a keyed receipt leaves the server, never location or proof.
  if (probe && ["/", "/_root.data", "/api/meta-events"].includes(url.pathname)) {
    const request = new Request(url, { method, headers: req.headers });
    const policy = requestPolicy(request, env, now);
    const hint = verifiedRegion(request, env, now) ? "state" : "none";
    const message = ["probe-v1", nonce, method, url.pathname, hint, policy.gpc, policy.regional].join("\n");
    res.set("X-BTS-Receipt", mac(key, message).toString("hex"));
  }
  return next();
}
