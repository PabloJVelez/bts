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
// Both Texas pilot ads, as written in the BTS-39 ad handoff. Every size runs both.
const ads = [
  { source: "ig", content: "menu_pricing" },
  { source: "fb", content: "pasta_dm" },
];

// A lazy image can be in the viewport one frame before its request starts.
async function decode(image) {
  await image.evaluate(async el => {
    if (!el.complete) {
      await new Promise((resolve, reject) => {
        el.addEventListener("load", resolve, { once: true });
        el.addEventListener("error", () => reject(new Error(el.src)), { once: true });
      });
    }
    await el.decode();
  }, undefined, { timeout: 6000 });
}

async function review([width, height, reduced, ad]) {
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
    const hook = ad.content;
    const res = await page.goto(base.origin + "/?utm_source=" + ad.source + "&utm_medium=paid_social&utm_campaign=bts_tx_consults_01&utm_content=" + hook);
    assert.equal(res.status(), 200);
    await page.waitForFunction(() => document.readyState === "complete");
    await page.waitForTimeout(400);
    assert.doesNotMatch(await page.locator("body").textContent(), /7x more likely|5 minutes|Get My Booking Page Built/i);
    // Offer claims BTS no longer makes, or that new chef sites do not support yet.
    assert.doesNotMatch(await page.locator("body").textContent(), /\$380|four tickets|4 tickets|deposit received|collect deposits(?!\?)|plus a commission|10.business.day/i);
    for (const selector of ["meta[name=description]", "meta[property='og:description']"]) {
      assert.doesNotMatch(await page.locator(selector).getAttribute("content"), /deposit/i);
    }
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
    for (const label of ["8 guests × $95", "$760", "After you approve", "Approved by you", "Chef calendar", "not BTS fees"]) {
      assert.ok(story.includes(label), "Missing sample text: " + label);
    }
    assert.ok(await sample.evaluate(el => [...el.querySelectorAll("*")].every(n => !n.clientWidth || n.scrollWidth <= n.clientWidth + 2)));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.equal(await page.locator("main section").first().locator("a").count(), 1);
    const sampleCall = sample.getByRole("button", { name: "Book a 30-minute walkthrough" });
    assert.equal(await sampleCall.count(), width < 768 ? 1 : 0, "Call button below sample when desktop header is hidden");
    const external = page.locator("main a[href='https://store.chefeventhub.com/']");
    assert.match(await external.innerText(), /custom-quote/);
    // The hero and walkthrough must use only the local, single-booking captures.
    const photo = page.locator('main section').first().locator('img');
    assert.equal(await photo.getAttribute("src"), "/images/dinner-service.jpg");
    assert.equal(await photo.evaluate(async el => { await el.decode(); return el.naturalWidth; }), 1280);
    assert.equal(await page.locator("main video").count(), 0);
    const screens = ["menu", "estimate", "review", "agenda"];
    const images = page.locator("#story img");
    assert.deepEqual(await images.evaluateAll(els => els.map(el => el.getAttribute("src"))),
      screens.map(screen => "/images/booking/" + screen + ".png"));
    const stage = page.locator("#story .sticky");
    if (reduced || height <= 735) {
      assert.equal(await stage.count(), 0);
      assert.equal(await page.locator("#story article").count(), screens.length);
      for (const img of await images.all()) {
        await img.scrollIntoViewIfNeeded();
        await decode(img);
        const box = await img.boundingBox();
        assert.ok(box.width > 200 && box.height > 50 && box.x >= 0 && box.x + box.width <= width);
      }
    } else {
      const frames = [0.12, 0.38, 0.63, 0.9];
      for (const [index, position] of frames.entries()) {
        await stage.evaluate((el, at) => {
          const r = el.parentElement.getBoundingClientRect();
          scrollTo({top: scrollY + r.top + (r.height - innerHeight) * at, behavior: "instant"});
        }, position);
        await page.waitForFunction(i => document.querySelector("#story h3")?.parentElement.textContent.includes("0" + (i + 1)), index);
        await page.waitForTimeout(480);
        await decode(images.nth(index));
        const shown = await stage.evaluate(el => {
          const caption = el.querySelector("h3").parentElement.getBoundingClientRect();
          const title = el.querySelector("h3").getBoundingClientRect();
          const text = el.querySelector("h3 + p").getBoundingClientRect();
          return Array.from(el.querySelectorAll("[data-panel]"), panel => {
            const rect = panel.getBoundingClientRect();
            return {
              opacity: Number(getComputedStyle(panel).opacity),
              fits: rect.top >= 64 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth &&
                (rect.bottom < caption.top || rect.left > caption.right) && title.top >= 64 && text.bottom <= innerHeight,
            };
          });
        });
        assert.equal(shown.length, screens.length);
        assert.equal(shown.filter(p => p.opacity > 0).length, 1, "Previous screen still visible");
        assert.equal(shown[index].opacity, 1, "Show the matching screen at full contrast");
        assert.ok(shown[index].fits, "Screen or caption clipped: " + screens[index] + " on " + width);
      }
    }
    assert.equal(await page.evaluate(() => performance.getEntriesByType("resource").some(
      e => /hero-chef|chefeve(?:nt|t)hub|\/videos\//i.test(e.name))), false, "Old media requested");
    const pricing = page.getByRole("button", { name: "How much does Behind the Sauté cost?" });
    await pricing.click();
    for (const term of [/\$499 for the year.*\$49\.99 a month/, /no setup fee/, /no commission on your events/, /within 30 days after launch/, /cancel the monthly plan any time by email/, /never renews automatically/]) {
      assert.match(await page.locator("#faq").innerText(), term);
    }
    const plans = (await page.locator("#pricing").innerText()).replace(/\s+/g, " ");
    assert.match(plans, /Yearly \$499 a year.*Monthly \$49\.99 a month/);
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
    console.log("PASS", ad.content, width, height, reduced ? "reduced motion" : "default");
  } finally {
    await page.close();
  }
}

// The three pages must state the same terms.
async function reviewPolicies() {
  const page = await browser.newPage({ serviceWorkers: "block" });
  await page.route("**/*", route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
  const expected = {
    "/terms": [/\$49\.99 per month and a yearly plan at \$499 per year/, /no setup fee and no commission/, /does not renew automatically/, /during the 12 months before/, /within 10 business days/, /cancel a monthly plan at any time by emailing/, /is an estimate, not a guarantee/],
    "/cancellation-policy": [/refund all fees the chef has paid/, /within 30 days after launch for a full refund/, /cancel a monthly plan at any time by emailing/, /based on the days left/, /within 10 business days/, /no commission/],
  };
  for (const [path, terms] of Object.entries(expected)) {
    const res = await page.goto(base.origin + path);
    assert.equal(res.status(), 200);
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    for (const term of terms) assert.match(text, term, path);
    assert.doesNotMatch(text, /30 days.? written notice|three months before|first month of maintenance|notice period|confirm\.\]/i, path);
    console.log("PASS", path);
  }
  await page.close();
}
try {
  const runs = ads.flatMap(ad => checks.map(([width, height, reduced = false]) => [width, height, reduced, ad]));
  for (let i = 0; i < runs.length; i += 3) await Promise.all(runs.slice(i, i + 3).map(review));
  await reviewPolicies();
} finally {
  await browser.close();
}
