// Shared by the Pixel, booking UI and event relay. A regional default is never consent.
/** @typedef {{ gpc: boolean, regional: boolean }} PrivacyPolicy */
/** @typedef {"allow" | "deny" | "gpc" | "regional" | "pending"} AdDecision */
export const choiceCookie = "bts_ads";
export const legacyChoiceCookie = "bts_ads_v1";
export const choiceDays = 180;
const version = "v2";

/** @param {boolean} allow */
export function choiceRecord(allow, now = Date.now()) {
  return [version, allow ? "allow" : "deny", now].join(".");
}

/**
 * Accept existing explicit v1 choices until their original cookie expires.
 * Never turn a broken, stale or conflicting record into regional permission.
 * @param {PrivacyPolicy} policy
 * @param {string} cookies
 * @returns {AdDecision}
 */
export function adDecision(policy, cookies, now = Date.now()) {
  if (policy.gpc) return "gpc";
  const records = cookies.split(";").map(s => s.trim()).filter(
    s => s.startsWith(choiceCookie + "=") || s.startsWith(legacyChoiceCookie + "=")
  );
  if (!records.length) return policy.regional === true ? "regional" : "pending";
  if (records.length !== 1) return "deny";
  const entry = records[0];
  if (entry.startsWith(legacyChoiceCookie + "=")) {
    return entry === legacyChoiceCookie + "=allow" ? "allow" : "deny";
  }
  const value = entry.slice(choiceCookie.length + 1);
  const [recordVersion, action, time, extra] = value.split(".");
  // Denials (and any invalid record) stay off. Only a current Allow can enable.
  if (action !== "allow" || recordVersion !== version || extra !== undefined || !/^\d{13}$/.test(time)) return "deny";
  const age = now - Number(time);
  // Small clock skew is possible between the browser and the server.
  return age >= -60_000 && age < choiceDays * 86_400_000 ? "allow" : "deny";
}

/** @param {AdDecision | undefined} decision */
export function permitsMeasurement(decision) {
  return decision === "allow" || decision === "regional";
}
