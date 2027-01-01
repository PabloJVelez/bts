// Run after npm run build. Never contact Meta or create an appointment.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright";
import express from "express";
import { createRequestHandler } from "@react-router/express";
import * as build from "../build/server/index.js";
import { locationProof } from "../edge/privacy-worker.mjs";

// Model the source of trusted headers only at the test server, never in browser data.
const edgeKey = "a".repeat(64);
const trusted = { cf: { country: "US", regionCode: "TX" }, secret: edgeKey };
let edge = {};
const app = express();
app.use(async (req, _res, next) => {
  try {
    const proof = await locationProof({
      cf: edge.cf, method: req.method, url: "https://behindthesaute.com" + req.originalUrl,
      headers: new Headers(req.headers),
    }, edge.secret);
    delete req.headers["x-bts-geo"];
    if (proof) req.headers["x-bts-geo"] = proof;
    next();
  } catch (err) { next(err); }
});
app.use(express.static("build/client"));
app.all("*", createRequestHandler({ build, mode: "production" }));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const url = origin + "/api/meta-events";
const typeId = randomUUID();
const event = "https://api.calendly.com/scheduled_events/" + randomUUID();
const invitee = event + "/invitees/" + randomUUID();
const pixel = "123456789012345";
const hash = s => createHash("sha256").update(s).digest("hex");
Object.assign(process.env, {
  META_MEASUREMENT_ENABLED: "true", META_SITE_ORIGIN: origin, META_PIXEL_ID: "", META_CAPI_TOKEN: "mock-capi",
  META_TEST_EVENT_CODE: "TEST123", META_TRUST_CF_IP: "false",
  META_PRIVACY_MODE: "opt-in", META_DEFAULT_POLICY: "opt-in", META_OPT_OUT_REGIONS: "", META_PRIVACY_EDGE_KEY: "",
  META_SIMPLE_CHOICE_REGIONS: "", BTS_REQUIRE_EDGE: "false",
  CALENDLY_BTS_EVENT_TYPE_ID: typeId, CALENDLY_API_TOKEN: "mock-calendar",
});
const deliveries = [], errors = [], attempts = [], requests = [];
const schedulerRequests = [];
const pixelRequests = [];
const nativeFetch = global.fetch;
let validBooking = true;
let overrides = {};
let holdLookup;
let lookups = 0;
global.fetch = async (target, options) => {
  const endpoint = String(target);
  if (endpoint === event || endpoint.startsWith(event + "/invitees/")) {
    assert.equal(options.headers.Authorization, "Bearer mock-calendar");
    lookups++;
    if (holdLookup) await holdLookup;
    return Response.json({ resource: endpoint === event ? {
      status: "active", event_type: "https://api.calendly.com/event_types/" + (validBooking ? typeId : randomUUID()),
    } : {
      status: "active", uri: endpoint.replace("/scheduled_events/", "/api/v2/scheduled_events/"), event, created_at: new Date().toISOString(),
      email: " Test@Example.COM ", questions_and_answers: [{ answer: "private" }], ...overrides,
    } });
  }
  assert.equal(endpoint, "https://graph.facebook.com/v27.0/" + pixel + "/events");
  assert.equal(options.headers.Authorization, "Bearer mock-capi");
  const payload = JSON.parse(options.body);
  assert.equal(payload.test_event_code, "TEST123");
  const [data] = payload.data;
  attempts.push(data);
  if (data.event_name === "TimeSelected" && attempts.filter(x => x.event_name === "TimeSelected").length === 1) {
    return new Response("", { status: 503 });
  }
  deliveries.push(data);
  return Response.json({ events_received: 1 });
};

async function until(check) {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await wait(75);
  }
  assert.fail("Timed out: " + check + "; errors: " + errors.join("; "));
}
let browser;
async function open({ mobile = false, gpc = false, gpcHeader = false, saved = false, storageState, blocked = false, broken = false, query = "fbclid=AbC_test-42" } = {}) {
  const p = await browser.newPage({ storageState, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", e => errors.push(e.message));
  if (gpc) await p.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { value: true }));
  if (gpcHeader) await p.setExtraHTTPHeaders({ "Sec-GPC": "1" });
  if (saved) {
    await p.context().addCookies([{ url: origin, name: "bts_ads_v1", value: "allow" }]);
  }
  await p.route("**/*", route => {
    const r = route.request();
    if (r.url().startsWith(origin + "/")) {
      if (r.url() === url) requests.push(r.postDataJSON());
      return route.continue();
    }
    if (r.url().startsWith("https://calendly.com/")) {
      schedulerRequests.push(r.url());
      return route.fulfill({ contentType: "text/html",
        body: "<script>parent.postMessage({event:'calendly.event_type_viewed'},'*')</script>Fake scheduler" });
    }
    if (r.url().startsWith("https://connect.facebook.net/")) {
      pixelRequests.push(r.url());
      if (blocked) return route.abort();
      if (broken) return route.fulfill({ contentType: "application/javascript",
        body: 'window.fbq.callMethod = () => { throw new Error("SDK failed"); }' });
      return route.fulfill({ contentType: "application/javascript",
        body: "document.cookie='_fbp=fb.1.1777777777777.98765;Path=/'" });
    }
    return route.abort();
  });
  const res = await p.goto(origin + "/?" + query);
  const html = await res.text();
  assert.doesNotMatch(html, /mock-capi|mock-calendar|TEST123|x-bts-edge-auth|x-bts-geo|US-(?:TX|MN|NE)/);
  assert.equal(html.includes(edgeKey), false);
  await p.waitForFunction(() => document.readyState === "complete");
  await p.evaluate(() => new Promise(resolve => requestIdleCallback(() => resolve(true))));
  assert.equal(await p.locator(".booking-frame, link[href='https://calendly.com']").count(), 0);
  return p;
}
const isChoice = c => ["bts_ads", "bts_ads_v1"].includes(c.name);
const choices = page => page.locator("footer").getByRole("button", { name: "Privacy Choices", exact: true });
const adDisclosure = page => page.locator("footer").getByRole("link", { name: "Meta ad sharing", exact: true });
const privacyDialog = page => page.getByRole("dialog", { name: /^(Privacy Choices|Cookies & Privacy)$/ });
async function openChoices(page) {
  const trigger = choices(page);
  await trigger.waitFor();
  assert.equal(await page.locator("dialog[open], aside[aria-label='Ad preferences']").count(), 0);
  await trigger.click();
  const dialog = privacyDialog(page);
  await dialog.waitFor();
  const bounds = await dialog.boundingBox();
  assert(bounds && bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width);
  assert.equal(await dialog.getByRole("link", { name: "Privacy Policy" }).getAttribute("href"), "/privacy#ad-privacy");
  return dialog;
}
async function allowAds(page) {
  const dialog = await openChoices(page);
  await dialog.getByRole("button", { name: "Allow", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
}
async function checkExternalOnly(page) {
  await page.locator("dialog[open]").waitFor();
  assert.equal(await page.locator(".booking-frame").count(), 0);
  assert.equal(await page.getByText("Load Calendly here").count(), 0);
  assert.equal(await page.getByRole("link", { name: /Open directly in Calendly/ }).getAttribute("href"), "https://calendly.com/pmltechpile/behind-the-saute-30-minute-chef-walkthrough");
  assert.match(await page.getByRole("link", { name: "Schedule by email" }).getAttribute("href"), /^mailto:/);
}
const queue = p => p.evaluate(() => window.fbq?.queue || []);
const post = (body, headers = {}) => nativeFetch(url, {
  method: "POST", body: JSON.stringify(body),
  headers: { origin, "content-type": "application/json", ...headers },
});
try {
  browser = await chromium.launch();
  let page = await open();
  assert.equal(await page.getByText("Privacy Choices").count(), 0);
  assert.equal((await post({})).status, 404);
  await page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first().click();
  await page.getByRole("button", { name: "Load Calendly here" }).waitFor();
  assert.equal(schedulerRequests.length, 0);
  await page.getByRole("button", { name: "Load Calendly here" }).click();
  await page.frameLocator(".booking-frame").getByText("Fake scheduler").waitFor();
  assert.equal(schedulerRequests.length, 1);
  assert.equal((await page.context().cookies()).some(isChoice), false);
  await page.close();
  process.env.META_PIXEL_ID = pixel;
  for (const key of ["META_MEASUREMENT_ENABLED", "META_CAPI_TOKEN", "CALENDLY_API_TOKEN", "CALENDLY_BTS_EVENT_TYPE_ID"]) {
    const value = process.env[key];
    delete process.env[key];
    assert.equal((await post({})).status, 404);
    if (key === "CALENDLY_API_TOKEN") {
      const response = await nativeFetch(origin);
      assert.doesNotMatch(await response.text(), new RegExp(pixel));
    }
    process.env[key] = value;
  }
  console.log("PASS off switch and missing server settings disable both channels");
  page = await open();
  await choices(page).waitFor();
  assert.equal(await page.getByRole("button", { name: "Allow", exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  await openChoices(page);
  await page.keyboard.press("Escape");
  await privacyDialog(page).waitFor({ state: "hidden" });
  assert.equal(await choices(page).evaluate(e => e === document.activeElement), true);
  assert.equal((await page.context().cookies()).some(isChoice), false);
  const undecided = page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first();
  await undecided.hover();
  await undecided.focus();
  await undecided.click();
  await page.getByRole("button", { name: "Load Calendly here" }).waitFor();
  assert.equal(await page.locator(".booking-frame").count(), 0);
  await page.close();
  page = await open();
  await page.goto(origin + "/privacy");
  await choices(page).waitFor();
  await page.getByText(/Meta ad measurement is off unless/).waitFor();
  await page.getByText(/Meta may combine this information/).waitFor();
  await openChoices(page);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.waitForTimeout(1100);
  assert.equal(await page.locator(".booking-frame").count(), 0);
  await page.close();
  page = await open({ mobile: true });
  assert.equal((await queue(page)).length, 0);
  await choices(page).waitFor();
  assert.equal(await page.getByRole("button", { name: "Decline" }).count(), 0);
  const compact = await openChoices(page);
  const details = compact.getByRole("button", { name: "Details" });
  const disclosure = compact.getByText(/hashed booking email/);
  await compact.getByText("Share your activity with Meta to measure and target ads?").waitFor();
  await compact.getByText("Tracking off", { exact: true }).waitFor();
  assert.equal(await details.getAttribute("aria-expanded"), "false");
  assert.equal(await disclosure.isVisible(), false);
  assert.ok((await compact.boundingBox()).height < 300);
  await details.click();
  await disclosure.waitFor();
  assert.equal(await details.getAttribute("aria-expanded"), "true");
  await compact.getByText(/You can book either way/).waitFor();
  await page.keyboard.press("Escape");
  await openChoices(page);
  assert.equal(await disclosure.isVisible(), false);
  assert.equal((await page.context().cookies()).some(isChoice), false);
  assert.equal(pixelRequests.length, 0);
  assert.equal(requests.length, 0);
  console.log("PASS compact choices, accessible details and no consent from disclosure");
  await page.getByRole("button", { name: "Decline" }).click();
  assert.match((await page.context().cookies()).find(c => c.name === "bts_ads")?.value ?? "", /^v2\.deny\.\d{13}$/);
  await page.reload();
  await choices(page).waitFor();
  assert.equal(await privacyDialog(page).count(), 0);
  await page.getByRole("button", { name: "Toggle menu" }).click();
  await page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first().click();
  await checkExternalOnly(page);
  await page.close();
  for (const signal of [{ gpc: true }, { gpcHeader: true }, { gpc: true, saved: true }, { gpcHeader: true, saved: true }]) {
    page = await open(signal);
    await openChoices(page);
    await privacyDialog(page).getByText(/Global Privacy Control/).waitFor();
    assert.equal(await privacyDialog(page).getByRole("button", { name: "Allow" }).count(), 0);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first().click();
    await checkExternalOnly(page);
    assert.equal(schedulerRequests.length, 1, "Only the explicit booking-only load may reach Calendly");
    assert.equal(pixelRequests.length, 0);
    assert.equal((await queue(page)).length, 0);
    assert.equal(requests.length, 0);
    assert.equal(deliveries.length, 0);
    await page.close();
  }
  console.log("PASS disabled / no opt-in / decline + mobile booking / browser and HTTP GPC");

  page = await open();
  await allowAds(page);
  await until(() => deliveries.length === 1);
  assert.equal(deliveries[0].event_name, "PageView");
  const savedAllow = await page.context().storageState();
  const cookies = savedAllow.cookies;
  assert.match(cookies.find(c => c.name === "bts_ads")?.value ?? "", /^v2\.allow\.\d{13}$/);
  const id = cookies.find(c => c.name === "bts_mid").value;
  const cookie = cookies.map(c => c.name + "=" + c.value).join("; ");
  const init = (await queue(page)).find(([command]) => command === "init");
  assert.deepEqual(init, ["init", pixel, { external_id: hash(id) }]);
  await page.evaluate(() => {
    const demo = document.querySelector('a[href="https://store.chefeventhub.com/"]');
    demo.addEventListener("click", e => e.preventDefault());
    demo.click();
  });
  const cta = page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first();
  await cta.hover();
  await page.waitForSelector(".booking-frame", { state: "attached" });
  await cta.click();
  await page.frameLocator(".booking-frame").getByText("Fake scheduler").waitFor();
  await page.getByRole("button", { name: "Close booking" }).click();
  await cta.click();
  const data = { event: "calendly.event_scheduled", payload: { invitee: { uri: invitee } } };
  await page.evaluate(data => window.postMessage(data, "*"), data);
  await until(() => deliveries.length === 3);
  assert.equal(deliveries.some(e => e.event_name === "Schedule"), false);
  const frame = page.frames().find(f => f.url().startsWith("https://calendly.com/"));
  let release;
  holdLookup = new Promise(resolve => { release = resolve; });
  await frame.evaluate(data => {
    parent.postMessage({ event: "calendly.date_and_time_selected" }, "*");
    parent.postMessage({ event: data.event, payload: { invitee: { uri: "https://invalid.example/" } } }, "*");
    const alternate = structuredClone(data);
    alternate.payload.invitee.uri = data.payload.invitee.uri.replace("/scheduled_events/", "/api/v2/scheduled_events/");
    parent.postMessage(alternate, "*");
    parent.postMessage(data, "*");
  }, data);
  await until(() => lookups === 2);
  assert.equal((await queue(page)).filter(x => x[1] === "Schedule").length, 0);
  const pending = requests.find(r => r.name === "Schedule");
  assert.equal((await post(pending, { cookie })).status, 409);
  assert.equal(lookups, 2);
  release();
  holdLookup = null;
  await until(() => deliveries.length === 5);
  await until(async () => (await queue(page)).some(x => x[1] === "Schedule"));
  console.log("PASS no premature conversion during Calendly lookup or concurrent duplicate");
  const browserEvents = (await queue(page)).filter(([type]) => type.startsWith("track"));
  assert.equal(browserEvents.length, 5);
  assert.deepEqual(deliveries.map(e => e.event_name).sort(), ["BookingOpened", "DemoClicked", "PageView", "Schedule", "TimeSelected"]);
  for (const e of deliveries) {
    const match = browserEvents.filter(([, name, , opts]) => name === e.event_name && opts.eventID === e.event_id);
    assert.equal(match.length, 1);
    assert.equal(e.user_data.external_id, hash(id));
    assert.match(e.user_data.fbc, /^fb\.1\.\d+\.AbC_test-42$/);
    assert.equal(e.user_data.fbp, "fb.1.1777777777777.98765");
    assert.equal(e.user_data.em, e.event_name === "Schedule" ? hash("test@example.com") : undefined);
    assert.equal(e.event_source_url, origin + "/");
    assert.doesNotMatch(JSON.stringify(e), /@|invitees|private|calendly\.com/);
  }
  const retried = attempts.filter(e => e.event_name === "TimeSelected");
  assert.equal(retried.length, 2);
  assert.equal(retried[0].event_id, retried[1].event_id);
  assert.equal(requests.length, 6);
  console.log("PASS five browser/server ID pairs, verified email hash, click attribution, single retry");

  const schedule = requests.find(r => r.name === "Schedule");
  assert.equal(schedule.invitee, invitee);
  assert.equal(schedule.eventId, hash(invitee));
  assert.equal((await post(schedule, { cookie })).status, 204);
  assert.equal((await post(schedule)).status, 403);
  assert.equal((await post(schedule, { cookie, origin: "https://other.example" })).status, 403);
  assert.equal((await post(schedule, { cookie, "sec-gpc": "1" })).status, 403);
  assert.equal((await post({ ...schedule, name: "Purchase" }, { cookie })).status, 400);
  assert.equal((await post({ ...schedule, invitee: "https://invalid.example" }, { cookie })).status, 400);
  validBooking = false;
  const other = event + "/invitees/" + randomUUID();
  assert.equal((await post({ name: "Schedule", invitee: other, eventId: hash(other) }, { cookie })).status, 400);
  // Even a structurally valid callback from the correct iframe must pass
  // server-side verification. Wait for the actual server rejection each time.
  for (const invalid of [
    { wrongType: true }, { status: "canceled" }, { rescheduled: true },
    { old_invitee: "prior-invitee" }, { created_at: new Date(Date.now() - 20 * 60000).toISOString() },
    { email: "" }, { event: event + "-other" }, { uri: event + "/invitees/" + randomUUID() },
  ]) {
    validBooking = !invalid.wrongType;
    overrides = invalid;
    const uri = event + "/invitees/" + randomUUID();
    const response = page.waitForResponse(r => r.url() === url && r.request().postDataJSON().eventId === hash(uri));
    await frame.evaluate(uri => parent.postMessage({ event: "calendly.event_scheduled", payload: { invitee: { uri } } }, "*"), uri);
    assert.equal((await response).status(), 400);
  }
  assert.equal(deliveries.length, 5);
  assert.equal((await queue(page)).filter(x => x[1] === "Schedule").length, 1);
  console.log("PASS eight invalid Calendly booking cases rejected on both channels");
  await page.keyboard.press("Escape");
  await openChoices(page);
  await Promise.all([page.waitForNavigation(), page.getByRole("button", { name: "Decline" }).click()]);
  assert.equal((await page.context().cookies()).some(c => ["_fbp", "_fbc", "bts_mid"].includes(c.name)), false);
  await page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first().click();
  await checkExternalOnly(page);
  assert.equal((await queue(page)).length, 0);
  await page.close();
  console.log("PASS replay, malformed event, origin, consent, booking and withdrawal guards");
  page = await open({ blocked: true });
  await allowAds(page);
  await until(() => deliveries.length === 6);
  assert.equal(deliveries[5].user_data.fbp, undefined);
  assert.deepEqual(errors, []);
  console.log("PASS Pixel script unavailable, no fabricated fbp, no browser errors");
  await page.close();
  page = await open({ broken: true, query: "utm_source=organic" });
  await allowAds(page);
  await page.waitForFunction(() => !!window.fbq?.callMethod);
  await page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first().click();
  await until(() => deliveries.length === 8);
  assert.equal(deliveries[7].user_data.fbc, undefined);
  assert.deepEqual(errors, []);
  await page.close();
  for (const query of ["email=test%40example.com", "utm_source=organic#access_token=private", "utm_source=instagram#sample?untrusted"]) {
    page = await open({ query });
    await allowAds(page);
    await page.getByRole("button", { name: "Allow", exact: true }).waitFor({ state: "hidden" });
    await wait(650);
    assert.equal((await queue(page)).length, 0);
    assert.equal(deliveries.length, 8);
    await page.close();
  }
  page = await open({ saved: true, mobile: true, query: "utm_source=instagram&utm_content=reply#sample" });
  await until(() => deliveries.length === 9);
  assert.equal(deliveries[8].event_name, "PageView");
  assert.equal(await privacyDialog(page).count(), 0);
  await openChoices(page);
  await privacyDialog(page).getByText("Tracking on").waitFor();
  await page.keyboard.press("Escape");
  await wait(650);
  assert.equal(deliveries.length, 9);
  await page.close();
  console.log("PASS footer-only choices, close without consent, mobile saved opt-in, GPC overrides");
  assert.deepEqual(errors, []);
  console.log("PASS broken SDK, no invented click, unexpected URL parameters and fragments suppressed");

  // Reopen the actual v2 opt-in in a clean context before testing any overrides.
  // Never use an empty cookie jar as evidence that GPC defeated saved consent.
  const activity = () => [pixelRequests.length, requests.length, deliveries.length, schedulerRequests.length];
  async function expectPair(page, before) {
    await until(() => deliveries.length === before + 1);
    assert.equal(await adDisclosure(page).getAttribute("href"), "/privacy#ad-privacy");
    const view = deliveries[before];
    assert.equal(view.event_name, "PageView");
    const pair = (await queue(page)).filter(x => x[1] === "PageView");
    assert.equal(pair.length, 1);
    assert.equal(pair[0][3].eventID, view.event_id);
  }
  let before = deliveries.length;
  page = await open({ storageState: savedAllow });
  await expectPair(page, before);
  await page.close();
  console.log("PASS a real v2 Allow restores one matched PageView without GPC");

  // No real location data, edge key or provider settings are used.
  process.env.META_PRIVACY_MODE = "regional";
  process.env.META_PRIVACY_EDGE_KEY = edgeKey;
  edge = trusted;
  async function expectOff(options, message) {
    const initial = activity();
    const p = await open(options);
    await choices(p).waitFor();
    assert.equal(await adDisclosure(p).count(), 0);
    assert.equal(await p.getByRole("button", { name: "Opt out", exact: true }).count(), 0);
    const dialog = await openChoices(p);
    await dialog.getByText(message).waitFor();
    await p.keyboard.press("Escape");
    const button = p.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first();
    await button.hover();
    await button.focus();
    await button.click();
    if (options.gpc || options.gpcHeader || options.storageState) await checkExternalOnly(p);
    else await p.getByRole("button", { name: "Load Calendly here" }).waitFor();
    await wait(650);
    assert.equal((await queue(p)).length, 0);
    assert.deepEqual(activity(), initial);
    await p.close();
  }
  const off = /^Tracking off$/;
  await expectOff({}, off);
  process.env.META_OPT_OUT_REGIONS = "US-TX,US-MN,US-NE";
  for (edge of [{}, { ...trusted, cf: { country: "US", regionCode: "WA" } }, { ...trusted, secret: "c".repeat(64) }]) {
    await expectOff({}, off);
  }
  console.log("PASS empty approval list, missing edge, unapproved region and bad edge key all require opt-in");

  edge = trusted;
  before = deliveries.length;
  page = await open();
  await expectPair(page, before);
  const regionCookies = await page.context().cookies();
  assert.equal(regionCookies.some(isChoice), false);
  const regionCookie = regionCookies.map(c => c.name + "=" + c.value).join("; ");
  assert.match(regionCookie, /bts_mid=/);
  const dialog = await openChoices(page);
  await dialog.getByText(/On by default in your region/).waitFor();
  await dialog.getByText(/measure and target ads/).waitFor();
  await page.keyboard.press("Escape");
  const regionCTA = page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).first();
  const calendarCount = schedulerRequests.length;
  await regionCTA.hover();
  await regionCTA.focus();
  await regionCTA.click();
  await page.getByRole("button", { name: "Load Calendly here" }).waitFor();
  await until(() => deliveries.length === before + 2);
  assert.equal(deliveries.at(-1).event_name, "BookingOpened");
  assert.equal(await page.locator(".booking-frame").count(), 0);
  assert.equal(schedulerRequests.length, calendarCount);
  assert.equal((await page.context().cookies()).some(isChoice), false);

  // Neither a client claim nor a stale page can override the current server policy.
  const fake = { name: "PageView", eventId: randomUUID(), regional: true };
  edge = {};
  assert.equal((await post(fake, { cookie: regionCookie })).status, 403);
  edge = trusted;
  assert.equal((await post(fake, { cookie: regionCookie, "sec-gpc": "1" })).status, 403);
  assert.equal((await post(fake, { cookie: regionCookie + "; bts_ads_v1=deny" })).status, 403);
  validBooking = true;
  overrides = {};
  const regionInvitee = event + "/invitees/" + randomUUID();
  await page.getByRole("button", { name: "Load Calendly here" }).click();
  await page.frameLocator(".booking-frame").getByText("Fake scheduler").waitFor();
  const scheduler = page.frames().find(f => f.url().startsWith("https://calendly.com/"));
  await scheduler.evaluate(uri => parent.postMessage({
    event: "calendly.event_scheduled", payload: { invitee: { uri } },
  }, "*"), regionInvitee);
  await until(async () => (await queue(page)).some(x => x[1] === "Schedule"));
  const booking = deliveries.at(-1);
  assert.equal(booking.event_id, hash(regionInvitee));
  assert.equal(booking.event_name, "Schedule");
  assert.equal(booking.user_data.em, undefined);
  assert.equal((await queue(page)).find(x => x[1] === "Schedule")[3].eventID, booking.event_id);
  assert.equal((await page.context().cookies()).some(isChoice), false);
  await page.keyboard.press("Escape");
  await allowAds(page);
  await wait(650);
  assert.equal(deliveries.length, before + 3);
  assert.equal((await queue(page)).filter(x => x[1] === "PageView").length, 1);
  assert.match((await page.context().cookies()).find(isChoice).value, /^v2\.allow\./);
  await page.close();
  console.log("PASS trusted mock region: matched events, no invented consent, no preload or email matching, no duplicate on Allow");

  for (const signal of [{ gpc: true }, { gpcHeader: true }]) {
    await expectOff(signal, /Global Privacy Control/);
    await expectOff({ ...signal, storageState: savedAllow }, /Global Privacy Control/);
  }
  console.log("PASS browser and HTTP GPC independently override both an eligible region and a real saved Allow");

  before = deliveries.length;
  page = await open({ mobile: true });
  await expectPair(page, before);
  await openChoices(page);
  await Promise.all([page.waitForNavigation(), page.getByRole("button", { name: "Decline" }).click()]);
  await choices(page).waitFor();
  const savedDeny = await page.context().storageState();
  assert.equal(savedDeny.cookies.some(c => ["_fbp", "_fbc", "bts_mid"].includes(c.name)), false);
  const refused = savedDeny.cookies.find(isChoice);
  assert.match(refused.value, /^v2\.deny\./);
  assert.equal((await post(fake, { cookie: regionCookie + "; bts_ads=" + refused.value })).status, 403);
  assert.equal((await queue(page)).length, 0);
  await page.close();
  await expectOff({ storageState: savedDeny }, off);
  assert.equal(deliveries.length, before + 1);
  console.log("PASS mobile opt-out clears identifiers, blocks the relay and persists across visits in an eligible region");

  for (const regionCode of ["TX", "MN", "NE"]) {
    edge = { ...trusted, cf: { country: "US", regionCode } };
    before = deliveries.length;
    page = await open({ mobile: regionCode !== "MN" });
    await expectPair(page, before);
    assert.equal((await page.context().cookies()).some(isChoice), false);
    const notice = page.locator("#regional-ad-notice");
    assert.equal(await notice.getByRole("link", { name: "Meta for ads" }).getAttribute("href"), "/privacy#ad-privacy");
    const stop = notice.getByRole("button", { name: "Opt out" });
    await Promise.all([page.waitForNavigation(), stop.click()]);
    await choices(page).waitFor();
    await wait(350);
    assert.equal(await stop.count(), 0);
    const cookies = await page.context().cookies();
    assert.match(cookies.find(isChoice).value, /^v2\.deny\./);
    assert.equal(cookies.some(c => ["_fbp", "_fbc", "bts_mid"].includes(c.name)), false);
    assert.equal((await queue(page)).length, 0);
    assert.equal(deliveries.length, before + 1);
    await page.close();
    console.log("PASS", regionCode, "default pair, inline notice, one-click withdrawal and clean reload");
  }
  edge = trusted;

  const initial = activity();
  process.env.META_MEASUREMENT_ENABLED = "false";
  page = await open({ storageState: savedAllow });
  assert.equal((await post(fake, { cookie })).status, 404);
  await wait(650);
  assert.deepEqual(activity(), initial);
  assert.equal((await queue(page)).length, 0);
  await page.close();
  assert.deepEqual(errors, []);
  console.log("PASS kill switch overrides both a trusted region and a saved opt-in");

  Object.assign(process.env, {
    META_MEASUREMENT_ENABLED: "true", META_PRIVACY_MODE: "opt-in", META_OPT_OUT_REGIONS: "",
    BTS_REQUIRE_EDGE: "true", META_SIMPLE_CHOICE_REGIONS: "US-TX,US-MN,US-NE",
  });
  const quiet = activity();
  for (edge of [{}, { ...trusted, cf: { country: "US", regionCode: "CA" } }, { ...trusted, secret: "c".repeat(64) }]) {
    page = await open();
    const full = await openChoices(page);
    for (const name of ["Decline", "Allow"]) await full.getByRole("button", { name, exact: true }).waitFor();
    await page.close();
  }
  assert.deepEqual(activity(), quiet);
  for (const regionCode of ["TX", "MN", "NE"]) {
    edge = { ...trusted, cf: { ...trusted.cf, regionCode } };
    const baseline = activity();
    for (const signal of [{ gpc: true }, { gpcHeader: true }]) {
      await expectOff(signal, /Global Privacy Control/);
      await expectOff({ ...signal, storageState: savedAllow }, /Global Privacy Control/);
    }
    await expectOff({}, off);
    await expectOff({ storageState: savedDeny }, off);
    assert.deepEqual(activity(), baseline);
    console.log("PASS fallback for CA and missing or invalid proof; GPC and booking without ads");

    page = await open({ mobile: true });
    for (const from of ["home", "privacy"]) {
      const panel = await openChoices(page);
      await panel.getByRole("link", { name: "Privacy Policy" }).click();
      await page.waitForURL(origin + "/privacy#ad-privacy");
      await privacyDialog(page).waitFor({ state: "hidden" });
      const section = page.locator("#ad-privacy");
      await section.getByText(/Choose Learn more, then Keep off/).waitFor();
      await section.getByText(/Choose Decline to stop future BTS ad sharing/).waitFor();
      await page.waitForFunction(() => {
        const y = document.querySelector("#ad-privacy h2").getBoundingClientRect().top;
        return y >= document.querySelector("header").getBoundingClientRect().bottom && y < window.innerHeight;
      });
      assert.equal((await page.context().cookies()).some(isChoice), false, from);
      assert.deepEqual(activity(), baseline, from);
    }
    await page.close();
    console.log("PASS mobile disclosure link reaches the instructions from home and the privacy page without opting in");

    page = await open({ mobile: true });
    const invite = await openChoices(page);
    const learn = invite.getByRole("button", { name: "Learn more" });
    const keepOff = invite.getByRole("button", { name: "Keep off" });
    await invite.getByText(off).waitFor();
    await invite.getByRole("button", { name: "Accept" }).waitFor();
    assert.equal(await invite.getByRole("button", { name: /Decline|Keep off/ }).count(), 0);
    await invite.getByRole("button", { name: "Close" }).click();
    assert.equal((await page.context().cookies()).some(isChoice), false);
    assert.deepEqual(activity(), baseline);
    await openChoices(page);
    await learn.click();
    await invite.getByText(/hashed booking email/).waitFor();
    await keepOff.waitFor();
    await page.keyboard.press("Escape");
    assert.equal((await page.context().cookies()).some(isChoice), false);
    await page.reload();
    await openChoices(page);
    assert.equal(await learn.getAttribute("aria-expanded"), "false");
    const isMatch = c => ["_fbp", "_fbc", "bts_mid"].includes(c.name);
    assert.equal((await page.context().cookies()).some(c => isChoice(c) || isMatch(c)), false);
    assert.equal((await queue(page)).length, 0);
    await learn.click();
    await keepOff.click();
    await page.reload();
    await openChoices(page);
    await invite.getByRole("button", { name: "Decline" }).waitFor();
    assert.match((await page.context().cookies()).find(isChoice).value, /^v2\.deny\./);
    assert.deepEqual(activity(), baseline);
    await page.close();
    console.log("PASS " + regionCode + " mobile: no tracking or implied choice on close, details or Escape; explicit Keep off persists");

    before = deliveries.length;
    page = await open({ mobile: true });
    const prompt = await openChoices(page);
    await prompt.getByRole("button", { name: "Accept", exact: true }).click();
    await expectPair(page, before);
    assert.match((await page.context().cookies()).find(isChoice).value, /^v2\.allow\./);
    await openChoices(page);
    await prompt.getByText("Tracking on", { exact: true }).waitFor();
    const active = activity();
    await Promise.all([page.waitForNavigation(), prompt.getByRole("button", { name: "Decline" }).click()]);
    await choices(page).waitFor();
    const withdrawn = await page.context().storageState();
    assert.equal(await adDisclosure(page).count(), 0);
    assert.match(withdrawn.cookies.find(isChoice).value, /^v2\.deny\./);
    assert.equal(withdrawn.cookies.some(isMatch), false);
    assert.equal((await queue(page)).length, 0);
    await page.close();
    await expectOff({ storageState: withdrawn }, off);
    assert.deepEqual(activity(), active);
    assert.deepEqual(errors, []);
    console.log("PASS " + regionCode + " Accept enables one matched event pair, first-level withdrawal clears IDs and remains off after reload");
  }
} finally {
  await browser?.close();
  global.fetch = nativeFetch;
  server.close();
}
