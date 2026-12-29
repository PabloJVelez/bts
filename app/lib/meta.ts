export const events = ["PageView", "DemoClicked", "BookingOpened", "TimeSelected", "Schedule"] as const;
export type AdEvent = (typeof events)[number];
export const consentCookie = "bts_ads_v1";
export const matchCookie = "bts_mid";
export const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const inviteePath = /^https:\/\/api\.calendly\.com\/(?:api\/v2\/)?scheduled_events\/([a-f0-9-]{36})\/invitees\/([a-f0-9-]{36})$/;

// Calendly documents both URI variants. Hash the same identity for both.
export function parseInvitee(value: unknown) {
  const parts = typeof value === "string" && inviteePath.exec(value);
  if (!parts || !uuid.test(parts[1]!) || !uuid.test(parts[2]!)) return null;
  const event = parts[1]!;
  const guest = parts[2]!;
  return { event, guest, uri: "https://api.calendly.com/scheduled_events/" + event + "/invitees/" + guest };
}

export function getCookie(cookies: string, name: string) {
  const prefix = name + "=";
  return cookies.split(";").map(s => s.trim()).find(s => s.startsWith(prefix))?.slice(prefix.length);
}
