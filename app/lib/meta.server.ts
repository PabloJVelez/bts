import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { env } from "node:process";
import { measurementEnabled } from "./meta-config.server.js";
import { adDecision, permitsMeasurement } from "./privacy-policy.js";
import { requestPolicy } from "./privacy-region.server.js";
import { events, getCookie, parseInvitee, matchCookie, uuid } from "./meta";

export function publicMetaConfig() {
  const pixel = env.META_PIXEL_ID;
  const origin = env.META_SITE_ORIGIN;
  if (!measurementEnabled() || !origin || !pixel) return null;
  return { pixel, origin };
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

// Never fetch a browser-supplied URL. Check both the scheduled event and
// the specific invitee against the BTS event type before matching a booking.
async function verifiedBooking(event: string, invitee: string, matchEmail: boolean) {
  const type = env.CALENDLY_BTS_EVENT_TYPE_ID;
  const token = env.CALENDLY_API_TOKEN;
  if (!type || !uuid.test(type) || !token) throw new Error("missing booking verification");
  const base = "https://api.calendly.com/scheduled_events/" + event;
  const lookup = async (url: string) => {
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error", signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) throw new Error("booking lookup failed");
    return (await res.json()).resource;
  };
  const [slot, guest] = await Promise.all([lookup(base), lookup(base + "/invitees/" + invitee)]);
  const age = Date.now() - Date.parse(guest.created_at);
  if (slot.event_type !== "https://api.calendly.com/event_types/" + type ||
      slot.status !== "active" || guest.status !== "active" || guest.event !== base ||
      parseInvitee(guest.uri)?.uri !== base + "/invitees/" + invitee || guest.rescheduled || guest.old_invitee ||
      !(age >= -60000 && age <= 15 * 60000)) return null;
  if (typeof guest.email !== "string") return null;
  const email = guest.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return null;
  // Regional eligibility alone never authorizes creating or sending a match hash.
  return { emailHash: matchEmail ? digest(email) : undefined };
}

// Cap work per process, even when a caller rotates cookie IDs. Also apply
// an edge rate limit before enabling. Do not trust arbitrary forwarded IPs.
const seen = new Map<string, number>();
const pending = new Set<string>();
const counts = new Map<string, number>();
let minute = 0;

export async function receiveMetaEvent(request: Request) {
  const config = publicMetaConfig();
  const headers = request.headers;
  const cookies = headers.get("cookie") || "";
  const id = getCookie(cookies, matchCookie);
  const ua = headers.get("user-agent");
  if (!config) return 404;
  // Re-evaluate the current request. A client cannot assert its own regional status.
  const decision = adDecision(requestPolicy(headers), cookies);
  if (headers.get("origin") !== config.origin || !permitsMeasurement(decision) ||
      !id || !uuid.test(id) || !ua) return 403;
  const size = Number(headers.get("content-length"));
  if (headers.get("content-type") !== "application/json" || size < 1 || !(size <= 1024)) return 400;
  const body = await request.json().catch(() => null);
  if (!events.includes(body?.name) || typeof body.eventId !== "string") return 400;
  const { name, eventId } = body;
  const match = parseInvitee(body.invitee);
  if (name === "Schedule") {
    if (!match || eventId !== digest(match.uri)) return 400;
  } else if (!uuid.test(eventId)) return 400;

  const now = Date.now();
  if (now - minute >= 60000) {
    counts.clear();
    minute = now;
    for (const [key, expiry] of seen) if (expiry <= now) seen.delete(key);
  }
  const key = name + ":" + eventId;
  // Never acknowledge an in-flight lookup as a verified Schedule.
  if ((seen.get(key) ?? 0) > now) return 204;
  if (pending.has(key)) return 409;
  if ((counts.get(id) || 0) >= 25 || (counts.get("*") || 0) >= 600) return 429;
  for (const k of [id, "*"]) counts.set(k, (counts.get(k) || 0) + 1);
  pending.add(key);

  const user: Record<string, string> = { external_id: digest(id), client_user_agent: ua.slice(0, 1024) };
  const fbp = getCookie(cookies, "_fbp");
  const fbc = getCookie(cookies, "_fbc");
  if (fbp && /^fb\.\d+\.\d{13}\.\d{1,30}$/.test(fbp)) user.fbp = fbp;
  if (fbc && /^fb\.\d+\.\d{13}\.[\w-]{1,500}$/.test(fbc)) user.fbc = fbc;
  // Opt in only behind a locked-down Cloudflare origin with header overwrite.
  const ip = env.META_TRUST_CF_IP === "true" && headers.get("cf-connecting-ip");
  if (ip && isIP(ip)) user.client_ip_address = ip;

  let provider = "Calendly";
  try {
    if (name === "Schedule" && match) {
      const booking = await verifiedBooking(match.event, match.guest, decision === "allow");
      if (!booking) return 400;
      if (booking.emailHash) user.em = booking.emailHash;
    }
    provider = "Meta";
    const result = await fetch("https://graph.facebook.com/v27.0/" + config.pixel + "/events", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.META_CAPI_TOKEN },
      body: JSON.stringify({
        data: [{
          event_name: name, event_id: eventId, event_time: Math.floor(now / 1000),
          action_source: "website", event_source_url: config.origin + "/", user_data: user,
        }],
        test_event_code: env.META_TEST_EVENT_CODE || undefined,
      }),
    });
    if (!result.ok || (await result.json()).events_received !== 1) throw new Error("not accepted");
    seen.set(key, now + (name === "Schedule" ? 16 : 5) * 60000);
    return 204;
  } catch {
    // Never log provider responses, request bodies, identifiers or credentials.
    console.warn("[measurement] delivery failed:", provider, name);
    return 502;
  } finally {
    pending.delete(key);
  }
}
