// Regression checks against a local BTS build. No outbound requests or bookings.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.env.AUDIT_URL || "http://127.0.0.1:3105");
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname), "Use a local review server");
const browser = await chromium.launch();
const checks = [
  [320, 568], [360, 740], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900],
  [390, 844, true], [1440, 900, true],
];

async function review([width, height, reduced = false]) {
  const page = await browser.newPage({
    viewport: { width, height }, reducedMotion: reduced ? "reduce" : "no-preference",
    isMobile: width < 768, hasTouch: width < 768, serviceWorkers: "block",
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  const traffic = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === base.origin && req.method() === "GET" && url.pathname !== "/api/meta-events") return route.continue();
    if (!["fonts.googleapis.com", "fonts.gstatic.com"].includes(url.hostname)) traffic.push(url.hostname + url.pathname);
    return route.abort();
  });
  try {
    const hook = reduced ? "guest" : "reply";
    const res = await page.goto(base.origin + "/?utm_source=instagram&utm_medium=paid_social&utm_content=" + hook);
    assert.equal(res.status(), 200);
    await page.waitForFunction(() => document.readyState === "complete");
    await page.waitForTimeout(400);
    assert.doesNotMatch(await page.locator("body").textContent(), /7x more likely|5 minutes|Get My Booking Page Built/i);
    assert.match(await page.locator("main section").first().textContent(), /event management for private chefs/i);
    assert.match(await page.locator("h1").innerText(), /paid bookings/);
    const cta = page.getByRole("button", { name: "Book a 30-minute walkthrough", exact: true });
    const hero = page.locator("main").getByRole("button", { name: "Book a 30-minute walkthrough" }).first();
    const bounds = await hero.boundingBox();
    assert.ok(bounds && bounds.height >= 44 && bounds.y + bounds.height <= height, "Primary CTA above fold");
    const sample = page.locator("#sample");
    await page.getByRole("link", { name: "See a sample booking" }).click();
    await page.waitForFunction(() => Math.abs(document.querySelector("#sample").getBoundingClientRect().top - 64) < 2);
    assert.equal(new URL(page.url()).searchParams.get("utm_content"), hook);
    assert.equal(new URL(page.url()).hash, "#sample");
    const story = (await sample.innerText()).replace(/\s+/g, " ");
    for (const label of ["8 guests × $95", "$760", "4 tickets × $95", "$380 deposit received", "Chef calendar", "not BTS fees"]) {
      assert.ok(story.includes(label), "Missing sample text: " + label);
    }
    assert.ok(await sample.evaluate(el => [...el.querySelectorAll("*")].every(n => !n.clientWidth || n.scrollWidth <= n.clientWidth + 2)));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.equal(await page.locator("main section").first().locator("a").count(), 1);
    const sampleCall = sample.getByRole("button", { name: "Book a 30-minute walkthrough" });
    assert.equal(await sampleCall.count(), width < 768 ? 1 : 0, "Call button below sample when desktop header is hidden");
    const external = page.locator("main a[href='https://store.chefeventhub.com/']");
    assert.match(await external.innerText(), /custom-quote/);
    const stage = page.locator("#story .sticky");
    if (reduced || height <= 735) {
      assert.equal(await stage.count(), 0);
      assert.equal(await page.locator("#story article").count(), 5);
    } else if (width < 1024) {
      const frames = [0.1, 0.34, 0.58, 0.82, 0.96];
      await stage.evaluate(el => {
        const paid = Array.from(el.querySelectorAll("p")).find(p => p.textContent.includes("deposit received"));
        const panel = paid.closest(".absolute");
        window.calendarOpacity = [];
        const observer = new MutationObserver(() => {
          window.calendarOpacity.push(Number(getComputedStyle(panel).opacity));
        });
        observer.observe(panel, { attributes: true, attributeFilter: ["style"] });
      });
      for (const [index, position] of frames.entries()) {
        await stage.evaluate((el, at) => {
          const r = el.parentElement.getBoundingClientRect();
          scrollTo({top: scrollY + r.top + (r.height - innerHeight) * at, behavior: "instant"});
        }, position);
        await page.waitForFunction(i => document.querySelector("#story h3")?.parentElement.textContent.includes("0" + (i + 1)), index);
        await page.waitForTimeout(500);
        const shown = await stage.evaluate(el => {
          const caption = el.querySelector("h3").parentElement.getBoundingClientRect().top;
          const paid = Array.from(el.querySelectorAll("p")).find(p => p.textContent.includes("deposit received"));
          const panels = [...Array.from(el.querySelectorAll("img"), img => img.parentElement), paid.closest(".absolute")];
          return panels.map(p => ({
            opacity: Number(getComputedStyle(p).opacity),
            fits: p.getBoundingClientRect().bottom < caption,
          }));
        });
        assert.equal(shown.length, 5);
        assert.equal(shown.filter(p => p.opacity > 0).length, 1, "Previous screen still visible");
        assert.equal(shown[index].opacity, 1, "Show the matching screen");
        assert.ok(shown[index].fits, "Caption overlaps screen " + (index + 1) + " on " + width);
      }
      const opacity = await page.evaluate(() => window.calendarOpacity);
      assert.ok(opacity.includes(0) && opacity.includes(1) && opacity.every(o => o === 0 || o === 1), "Calendar must never be translucent");
      const paid = await stage.getByText("$380 deposit received", { exact: true }).boundingBox();
      const caption = await stage.locator("h3").evaluate(el => el.parentElement.getBoundingClientRect().top);
      assert.ok(paid && paid.y + paid.height < caption && paid.x >= 0 && paid.x + paid.width < width, "Caption covers paid example");
    }
    const pricing = page.getByRole("button", { name: "How much does Behind the Sauté cost?" });
    await pricing.click();
    assert.match(await page.locator("#faq").innerText(), /commission on bookings/);
    assert.match(await page.locator("#faq").innerText(), /before paid work starts/);
    const menu = page.getByRole("button", { name: "Toggle menu" });
    if (width < 768) {
      await menu.click();
      assert.equal(await menu.getAttribute("aria-expanded"), "true");
      await page.keyboard.press("Escape");
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
      await menu.click();
    }
    const dialog = page.locator("dialog.booking-dialog[open]");
    await cta.first().focus();
    await page.keyboard.press("Enter");
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /30-minute BTS walkthrough/);
    assert.equal(await dialog.locator("iframe").count(), 0);
    assert.ok(await dialog.locator("a[href^='mailto:']").isVisible());
    assert.ok(await dialog.locator("a[href^='https://calendly.com/']").isVisible());
    const box = await dialog.boundingBox();
    assert.ok(box && box.y >= 0 && box.height < height && box.x >= 0 && box.width <= width);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    const focusTarget = width < 768 ? menu : cta.first();
    assert.ok(await focusTarget.evaluate(el => document.activeElement === el), "Restore keyboard focus");
    for (const button of await page.locator("main").getByRole("button", { name: "Book a 30-minute walkthrough", exact: true }).all()) {
      await button.click();
      await dialog.waitFor();
      await dialog.getByRole("button", {name: "Close booking"}).click();
    }
    assert.deepEqual(traffic, []);
    assert.deepEqual(errors, []);
    console.log("PASS", width, height, reduced ? "reduced motion" : "default");
  } finally {
    await page.close();
  }
}
try {
  for (let i = 0; i < checks.length; i += 3) await Promise.all(checks.slice(i, i + 3).map(review));
} finally {
  await browser.close();
}
