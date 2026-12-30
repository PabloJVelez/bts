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
  if (mode === "regional" && regions.length && !/^[a-f0-9]{64}$/.test(settings.META_PRIVACY_EDGE_KEY ?? "")) {
    issues.push("META_PRIVACY_EDGE_KEY");
  }
  return { issues, approved: mode === "regional" && !issues.length ? regions : [] };
}

/**
 * Recheck at the origin on both document loads and relay calls. Only the
 * decision leaves the server; the proof is neither a cookie nor consent.
 * @param {Request} request
 */
export function requestPolicy(request, settings = env, now = Date.now()) {
  const signal = request.headers.get("sec-gpc");
  if (signal !== null && signal !== "0") return { gpc: true, regional: false };
  const strict = { gpc: false, regional: false };
  const { approved } = regionalConfig(settings);
  if (!approved.length) return strict;
  const proof = request.headers.get("x-bts-geo") || "";
  const parts = /^(v1\.(US-[A-Z]{2})\.(\d{10}))\.([a-f0-9]{64})$/.exec(proof);
  if (!parts || !approved.includes(parts[2])) return strict;
  const age = Math.floor(now / 1000) - Number(parts[3]);
  if (age < -5 || age > 30) return strict;
  const site = "https://behindthesaute.com";
  const url = new URL(request.url);
  // TLS terminates at the reverse proxy. Match the exact host without trusting
  // forwarded protocol or IP headers. Only the synthetic test site uses loopback.
  if (url.host !== "behindthesaute.com" && !(url.origin === settings.META_SITE_ORIGIN && /^http:\/\/127\.0\.0\.1:\d+$/.test(url.origin))) return strict;
  const payload = [site, request.method, url.pathname, parts[1]].join("\n");
  const expected = createHmac("sha256", Buffer.from(settings.META_PRIVACY_EDGE_KEY, "hex")).update(payload).digest();
  return { gpc: false, regional: timingSafeEqual(expected, Buffer.from(parts[4], "hex")) };
}
