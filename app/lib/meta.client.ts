import { DEMO_STOREFRONT_URL } from "./demo-storefront";
import {
  adDecision, choiceCookie, choiceDays, choiceRecord, legacyChoiceCookie, permitsMeasurement,
  type PrivacyPolicy,
} from "./privacy-policy.js";
import { getCookie, parseInvitee, matchCookie, uuid, type AdEvent } from "./meta";

type Pixel = ((...args: unknown[]) => void) & {
  queue: unknown[][];
  callMethod?: (...args: unknown[]) => void;
  push?: Pixel;
  loaded: boolean;
  version: string;
};
declare global {
  interface Window { fbq?: Pixel; _fbq?: Pixel }
}

const cookie = (name: string) => getCookie(document.cookie, name);
const write = (name: string, value: string, days: number, domain = "") => {
  document.cookie = name + "=" + value + ";Path=/;SameSite=Lax;Max-Age=" + days * 86400 +
    (location.protocol === "https:" ? ";Secure" : "") + domain;
};

// Honor withdrawal on this page even when the browser refuses cookie writes.
let declinedHere = false;

export function preference(policy: PrivacyPolicy) {
  if (policy.gpc || ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true)) return "gpc";
  return declinedHere ? "deny" : adDecision(policy, document.cookie);
}

export function chooseAds(allow: boolean) {
  const record = choiceRecord(allow);
  write(choiceCookie, record, choiceDays);
  const persisted = cookie(choiceCookie) === record;
  if (persisted) write(legacyChoiceCookie, "", 0);
  declinedHere = !allow || !persisted;
  if (!allow) {
    try { window.fbq?.("consent", "revoke"); } catch { /* Still remove cookies. */ }
    for (const name of [matchCookie, "_fbp", "_fbc"]) {
      write(name, "", 0);
      write(name, "", 0, ";Domain=" + location.hostname);
    }
    // Unload third-party code and discard the old match ID on withdrawal.
    if (persisted && (window.fbq || document.querySelector(".booking-frame"))) location.reload();
  }
}

function installPixel() {
  if (window.fbq) return window.fbq;
  const fbq: Pixel = Object.assign(function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }, { queue: [] as unknown[][], loaded: true, version: "2.0" });
  fbq.push = fbq;
  window.fbq = window._fbq = fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  return fbq;
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

let report: ((name: AdEvent, invitee?: string) => void) | undefined;

export function bookingSignal(name: "BookingOpened" | "TimeSelected" | "Schedule", invitee?: unknown) {
  report?.(name, typeof invitee === "string" ? invitee : undefined);
}

export function startMeasurement(pixel: string, policy: PrivacyPolicy) {
  if (location.pathname !== "/" || !permitsMeasurement(preference(policy)) || !crypto.subtle) return;
  // The Pixel automatically reads the full URL. Never load it for unexpected
  // query parameters (such as an email, provider callback or reset token).
  if (!["", "#sample", "#story", "#faq"].includes(location.hash)) return;
  const query = new URLSearchParams(location.search);
  for (const [key, value] of query) {
    if (!/^(fbclid|utm_(source|medium|campaign|id|term|content)|campaign_id|adset_id|ad_id)$/.test(key) ||
        value.includes("@")) return;
  }
  let id = cookie(matchCookie);
  if (!id || !uuid.test(id)) {
    id = crypto.randomUUID();
    write(matchCookie, id, 90);
    if (cookie(matchCookie) !== id) return;
  }
  // Never invent a click. Preserve the first observation time for repeat visits.
  const click = query.get("fbclid");
  if (click && /^[\w-]{1,500}$/.test(click) && cookie("_fbc")?.split(".").at(-1) !== click) {
    write("_fbc", "fb.1." + Date.now() + "." + click, 90);
  }
  let active = true;
  const allowed = () => active && permitsMeasurement(preference(policy)) && cookie(matchCookie) === id;
  const ready = digest(id).then(external_id => {
    if (!allowed()) return;
    const fbq = installPixel();
    fbq("set", "autoConfig", false, pixel);
    fbq("init", pixel, { external_id });
    return fbq;
  }).catch(() => undefined);
  const sent = new Set<string>();
  async function send(name: AdEvent, invitee?: string) {
    if (!allowed()) return;
    let eventId: string;
    if (name === "Schedule") {
      const match = parseInvitee(invitee);
      if (!match) return;
      invitee = match.uri;
      eventId = await digest(match.uri);
    } else {
      eventId = crypto.randomUUID();
    }
    const fbq = await ready;
    const key = name === "Schedule" ? eventId : name;
    if (!allowed() || sent.has(key)) return;
    sent.add(key);
    const track = () => {
      if (!allowed()) return;
      const standard = name === "PageView" || name === "Schedule";
      try {
        fbq?.(standard ? "track" : "trackCustom", name, {}, { eventID: eventId });
      } catch {
        // A blocked or broken SDK must not interrupt first-party delivery.
      }
    };
    // Do not count a browser booking until our server has verified it.
    if (name !== "Schedule") track();
    // Allow the Pixel to set _fbp on first visit. Still send if it is blocked.
    if (!cookie("_fbp")) await new Promise(resolve => setTimeout(resolve, 500));
    if (!allowed()) return;
    const body = JSON.stringify({ name, eventId, invitee });
    const post = () => fetch("/api/meta-events", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body, keepalive: true, mode: "same-origin", referrerPolicy: "origin",
    }).catch(() => null);
    let result = await post();
    if (!result || result.status === 409 || result.status >= 500) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      if (!allowed()) return;
      result = await post(); // same ID on retry
    }
    if (name === "Schedule" && result?.status === 204) track();
  }
  report = (name, invitee) => { void send(name, invitee).catch(() => {}); };
  const clickDemo = (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest("a")?.href === DEMO_STOREFRONT_URL) report?.("DemoClicked");
  };
  document.addEventListener("click", clickDemo);
  report("PageView");
  return () => {
    active = false;
    report = undefined;
    document.removeEventListener("click", clickDemo);
  };
}
