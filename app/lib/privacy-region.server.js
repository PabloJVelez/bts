import { timingSafeEqual } from "node:crypto";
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
 * The trusted edge must overwrite the marker AND both geo headers, not forward
 * client input. This gate is separate from forwarding an IP address to Meta.
 * Only two booleans may leave the server. Never return a location or secret.
 * @param {Headers} headers
 */
export function requestPolicy(headers, settings = env) {
  const signal = headers.get("sec-gpc");
  if (signal !== null && signal !== "0") return { gpc: true, regional: false };
  const { approved } = regionalConfig(settings);
  const strict = { gpc: false, regional: false };
  if (!approved.length || headers.get("cf-ipcountry") !== "US") return strict;
  const region = headers.get("cf-region-code");
  if (!region || !approved.includes("US-" + region)) return strict;
  const marker = headers.get("x-bts-edge-auth");
  if (!marker || !/^[a-f0-9]{64}$/.test(marker)) return strict;
  return {
    gpc: false,
    regional: timingSafeEqual(Buffer.from(marker), Buffer.from(settings.META_PRIVACY_EDGE_KEY)),
  };
}
