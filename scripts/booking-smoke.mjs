import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.AUDIT_URL || 'http://127.0.0.1:3105';
const regional = process.env.EXPECT_REGIONAL_ADS === 'true';
// Both Texas pilot ads, as written in the BTS-39 ad handoff.
const ads = ['menu_pricing', 'pasta_dm'];
const browser = await chromium.launch();
try {
  await Promise.all(ads.flatMap(ad => [false, true].map(async mobile => {
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
    page.setDefaultTimeout(30000);
    const errors = [];
    const contacts = [];
    const events = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (regional && url.origin === new URL(base).origin && url.pathname === '/api/meta-events') {
        events.push(route.request().postDataJSON().name);
        return route.fulfill({ status: 204 });
      }
      if (regional && url.href === 'https://connect.facebook.net/en_US/fbevents.js') {
        return route.fulfill({ contentType: 'application/javascript', body: '' });
      }
      if (/(^|\.)(facebook\.net|facebook\.com|fbcdn\.net|google-analytics\.com|googletagmanager\.com|doubleclick\.net)$/.test(url.hostname) || url.pathname === '/api/meta-events') {
        contacts.push('tracking');
        return route.abort();
      }
      if (url.hostname === 'calendly.com') contacts.push('scheduler');
      return route.continue();
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('/?utm_source=ig&utm_medium=paid_social&utm_campaign=bts_tx_consults_01&utm_content=' + ad, base).href);
    await page.waitForFunction(() => document.querySelector('body')?.innerText.includes('Book a 30-minute walkthrough'));
    if (mobile) await page.getByRole('button', { name: 'Toggle menu' }).click();
    const cta = page.getByRole('button', { name: 'Book a 30-minute walkthrough', exact: true }).filter({ visible: true }).first();
    await cta.hover();
    await page.waitForTimeout(1200);
    assert.deepEqual(contacts, [], 'No external calendar or ad request on idle or hover');
    assert.deepEqual(events, regional ? ['PageView'] : []);
    assert.equal(await page.locator('.booking-frame').count(), 0);
    const start = Date.now();
    await cta.click();
    await page.locator('dialog[open]').waitFor();
    console.log(JSON.stringify({ ad, mobile, modalMs: Date.now() - start }));
    assert.deepEqual(contacts, [], 'No provider request until the visitor chooses Calendly');
    await page.getByRole('button', { name: 'Load Calendly here' }).click();
    const frame = page.frameLocator('.booking-frame');
    await frame.getByText(mobile ? 'Select a Day' : 'Select a Date & Time', { exact: true }).waitFor({ timeout: 30000 });
    await page.locator('.booking-status').waitFor({ state: 'hidden', timeout: 10000 });
    assert.equal(await page.getByRole('link', { name: 'Open directly in Calendly' }).count(), 0, 'Ready scheduler should hide the direct fallback');
    const bounds = await page.locator('.booking-dialog').boundingBox();
    assert(bounds.x >= 0 && bounds.width <= page.viewportSize().width);
    const originalFrame = page.frames().find(f => f.url().startsWith('https://calendly.com/pmltechpile/behind-the-saute-30-minute-chef-walkthrough'));
    await page.getByRole('button', { name: 'Close booking', exact: true }).click();
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.body.style.overflow === '', null, { timeout: 3000 });
    if (mobile) await page.getByRole('button', { name: 'Toggle menu' }).click();
    await cta.click();
    await page.locator('dialog[open]').waitFor();
    assert(page.frames().includes(originalFrame), 'Reopening should retain the loaded scheduler');
    assert.deepEqual(events, regional ? ['PageView', 'BookingOpened'] : []);
    assert.equal(await page.getByRole('link', { name: 'Open directly in Calendly' }).count(), 0, 'Retained scheduler should keep the fallback hidden');
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ ad, mobile, calendarLoaded: true, retainedOnReopen: true, pageErrors: errors }));
    await page.close();
  })));
  const page = await browser.newPage();
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === new URL(base).origin && route.request().method() === 'GET' && url.pathname !== '/api/meta-events'
      ? route.continue() : route.abort();
  });
  await page.goto(base);
  await page.getByRole('button', { name: 'Book a 30-minute walkthrough', exact: true }).first().click();
  await page.locator('dialog[open]').waitFor();
  await page.getByRole('button', { name: 'Load Calendly here' }).click();
  assert.equal(await page.getByRole('link', { name: 'Open directly in Calendly' }).getAttribute('href'), 'https://calendly.com/pmltechpile/behind-the-saute-30-minute-chef-walkthrough');
  await page.getByRole('status').filter({ hasText: 'taking longer' }).waitFor({ timeout: 12000 });
  await page.getByRole('button', { name: 'Close booking' }).click();
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  console.log('Blocked Calendly: immediate modal, fallback link, timeout message, close all passed');
} finally {
  await browser.close();
}
