// Shared by the server and offline preflight. Return key names, never secrets.
import { createHash } from "node:crypto";
import { env } from "node:process";

// This is the BTS acquisition site, not a tenant or preview deployment.
const website = "https://behindthesaute.com";
// Pin the approved destinations without publishing raw account or booking IDs.
const fingerprint = (value) => createHash("sha256").update(value).digest("hex");
const pixelPin = "fb24bc17ca354b1806783720402e7d0febcc43a3b2e9ce8de17874543ab935b2";
const meetingPin = "092c48751477e51a5292c4eae6e27005d1f4e50c12d732fc6435a68c154a10fc";

export function measurementIssues({ productionOnly = false } = {}) {
  const issues = [];
  const origin = env.META_SITE_ORIGIN ?? "";
  const pixelId = env.META_PIXEL_ID ?? "";
  const eventType = env.CALENDLY_BTS_EVENT_TYPE_ID ?? "";
  const local = !productionOnly && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin);
  if (env.META_MEASUREMENT_ENABLED && !["true", "false"].includes(env.META_MEASUREMENT_ENABLED)) {
    issues.push("META_MEASUREMENT_ENABLED");
  }
  if (!local && origin !== website) issues.push("META_SITE_ORIGIN");
  const livePixel = fingerprint(pixelId) === pixelPin;
  const validPixel = local ? /^\d{5,25}$/.test(pixelId) && !livePixel : livePixel;
  const validType = local ? /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(eventType) : fingerprint(eventType) === meetingPin;
  if (!validPixel) issues.push("META_PIXEL_ID");
  if (!validType) issues.push("CALENDLY_BTS_EVENT_TYPE_ID");
  for (const key of ["CALENDLY_API_TOKEN", "META_CAPI_TOKEN"]) {
    const token = env[key];
    if (!token || /\s/.test(token) || token.startsWith("$") || /^(undefined|null|changeme)$/i.test(token)) issues.push(key);
  }
  // Meta also processes test events. Never attach a test code to the live site.
  if (local ? !env.META_TEST_EVENT_CODE?.trim() : !!env.META_TEST_EVENT_CODE) issues.push("META_TEST_EVENT_CODE");
  return issues;
}

export function measurementEnabled() {
  return env.META_MEASUREMENT_ENABLED === "true" && measurementIssues().length === 0;
}
