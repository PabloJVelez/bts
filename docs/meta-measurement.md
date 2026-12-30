# Behind the Sauté: Meta launch notes

Scope: chef acquisition on the BTS homepage only. Not the demo storefront, client sites, admin, legal pages, email outreach, paid dinner orders or offsite links. Both channels default to off. No CRM needed. No campaign creation or budget changes.

## Owner and assets

Use the existing behindthesaute [business portfolio](https://business.facebook.com/), linked ad account and Behind the Sauté Website [dataset](https://business.facebook.com/events_manager/). Do not create a second dataset or enable a second integration. Confirm Page, Instagram, billing, domain and ad eligibility separately before spending. Use manual advanced matching and direct Conversions API. No duplicate GTM tag, auto events, automatic matching, URL conversion, native Calendly Pixel or Event Setup Tool rule for the same action.

## Event contract

- PageView (standard): homepage visit permitted by the privacy policy. DemoClicked (custom): outbound demo link, not a verified demo view. BookingOpened and TimeSelected (custom): explicit open and Calendly selection. Once per page, never from preload.
- Schedule (standard): optimize for a confirmed embedded sales call. No Lead or Purchase mirror. The Calendly frame's event_scheduled message must include an invitee URI. Deterministic event ID = SHA-256 of the canonical URI (with /api/v2 removed), **not** the email. The server checks an active, non-rescheduled invitee created within 15 minutes on the exact event type. The browser fires Schedule only after the server confirms successful CAPI delivery. Invalid bookings produce neither event. Provider outages can lose the conversion; closing the page early can leave only a server event. One retry uses the original event ID.
- This is a browser-triggered server relay, not an independent durable webhook. An off decision, blocked first-party JavaScript, abandoned requests, unrecognized landing parameters, and direct/offsite Calendly bookings can mean no event. Later: signed Calendly webhook with durable consent/attribution correlation and the **same** Schedule ID, not a second conversion. CRM useful for qualified, attended and closed outcomes only.
- Manual Pixel advanced matching uses a hashed external ID; same ID on CAPI, plus user agent, valid fbp/fbc if present and optional verified client IP. CAPI Schedule adds SHA-256 of trimmed, lowercase invitee email only for explicit Allow. No email in the browser integration, no free text or answers in Meta payloads. Only use non-personal campaign URLs, including fragments and referrers.

## Privacy decisions and regional rollout

There is no automatic banner or booking consent prompt. The footer **Privacy Choices** dialog shows the current setting, whether it is a regional default, and the Allow and Decline actions. Booking does not require ad measurement. This is a first-party implementation, not a legal determination of where default-on advertising is permitted.

1. The measurement switch and valid destination configuration are required. The browser checks the site origin and landing URL. The server independently evaluates each event using its own headers, cookies and origin checks, never a policy supplied in the event body.
2. Global Privacy Control wins over every choice and region. Either `navigator.globalPrivacyControl` or `Sec-GPC: 1` suppresses browser activity and the browser's relay call. The server checks the HTTP signal independently.
3. An explicit Decline keeps both channels off; an explicit Allow enables measurement. Only an explicit Allow enables scheduler warming on homepage booking intent and email matching on a verified Schedule.
4. With no choice, require opt-in everywhere except an explicitly approved region with trusted edge data. A regional default permits the normal Pixel and CAPI event pair and 90-day matching identifiers, **not** a consent record. Never infer Allow from a visit, booking, dialog close or regional eligibility.

The first-party `bts_ads` cookie stores `v2.allow.<epoch-ms>` or `v2.deny.<epoch-ms>` for up to 180 days, only on a visitor action. Existing `bts_ads_v1` choices work until their original expiry or replacement. Invalid, stale or conflicting records fail closed. This is a per-browser preference, not a server-side consent ledger. A cleared or expired cookie leaves no remembered choice. Withdrawal removes matching cookies and reloads if needed to unload third-party code; it cannot recall events already sent.

**Safe staging settings** (runtime only, no regions approved):

```dotenv
META_PRIVACY_MODE=regional
META_DEFAULT_POLICY=opt-in
META_OPT_OUT_REGIONS=
```

- Unset mode or `opt-in` keeps the existing strict default. Only `regional` reads an approval list. The fallback can only be `opt-in`. The comma-separated allowlist accepts exact uppercase US state or DC codes in `US-XX` form, no country-wide values or wildcards. A supported identifier is not an approval. Keep the list empty until the owner has reviewed applicable notice, opt-out and legal requirements and recorded the decision and review date for each region.
- Before adding **any** entry, restrict origin access to the trusted edge. The edge must discard client-supplied values, set `CF-IPCountry` and `CF-Region-Code` from its own geolocation, and overwrite `X-BTS-Edge-Auth` with a private random 32-byte value encoded as 64 lowercase hex characters. Provide the same value as the runtime-only `META_PRIVACY_EDGE_KEY` on the origin. Never send this header to other destinations, the browser, caches or logs. Keep this separate from `META_TRUST_CF_IP`. Without a trusted edge, leave the list empty.
- The loader exposes only GPC and regional booleans for the decision, not location or the key. Preserve `private, no-store` for HTML and loader data. Apply the same edge rules to pages, loader data and the relay. Missing or mismatched proof, unknown geography or invalid settings never grant a regional default. Preflight rejects invalid regional settings; runtime falls back to explicit opt-in.
- Verify an allowed test fixture, an unlisted region, missing proof, independent GPC signals, withdrawal and a real saved choice with mocks before authorizing rollout. To revoke regional defaults, clear the list or set `META_PRIVACY_MODE=opt-in` and restart all replicas. Existing explicit opt-ins still work. To disable both channels for everyone, use the measurement switch below. Open pages need a reload to pick up new settings.

## Coolify rollout (requires owner approval)

Release the booking privacy changes with measurement still off. The calendar must not load on idle, including on legal pages. Without an explicit ad choice, including under regional defaults, opening the dialog offers an explicit calendar-only choice that does not grant advertising consent. Decline and GPC offer an external link and email without an embedded frame. On the homepage, opted-in visitors can warm the scheduler on booking intent. External bookings are not measured. Confirm the privacy policy effective date against the actual publication date.

1. Build with the existing Coolify Dockerfile settings. First release with META_MEASUREMENT_ENABLED=false. Check the homepage and scheduler, no Pixel requests, and a 404 for POST /api/meta-events. Do not submit a booking.
2. Set these **runtime-only** variables on the BTS web service, not the builder, preview environment or client. Never put credentials in source, build args, VITE_ variables, logs or chat.

   - META_SITE_ORIGIN=https://behindthesaute.com
   - META_PIXEL_ID from the approved website dataset (keep as a string)
   - CALENDLY_BTS_EVENT_TYPE_ID from the active scheduling event type (pmltechpile/30min, not an appointment ID)
   - META_CAPI_TOKEN and CALENDLY_API_TOKEN as server secrets. A token in a separate gateway is not injected into the website. Limit Calendly access to the required scheduled event and invitee reads. Do not enable META_TEST_EVENT_CODE: it is rejected in production. Test codes do not isolate real events.

3. Check Coolify's preview scope separately: new production entries can be mirrored even when preview deployments are disabled. In the newly deployed container, use `node scripts/meta-preflight.mjs` with the switch off. Exit 0 means the required settings are present and the public IDs match, **not** that either provider accepted the credentials. Errors name only the keys. Missing or invalid core provider settings keep both channels disabled. Confirm the regional count is zero unless a separate rollout was approved.
4. Before enabling, review the privacy text and effective date. Rate-limit POST /api/meta-events at the edge; local replay and volume limits are per process. Exclude bodies, sensitive headers and provider responses from logs. Honor private/no-store for HTML and loader data. META_TRUST_CF_IP defaults off. Only enable after confirming direct origin access is blocked and the proxy overwrites CF-Connecting-IP. Never substitute a proxy IP.
5. Enable only with separate authorization: set META_MEASUREMENT_ENABLED=true and restart/redeploy with the new runtime settings. Repeat preflight. Use a fresh browser to verify consent, denial, Global Privacy Control and withdrawal. To roll back, set the switch to false and restart all replicas. Verify a fresh page and disabled POST again. Previously open tabs must reload to unload the Pixel.

## Validation before any spend

Cloudflare: verify the zone rate limit is enabled for the apex host, POST method and exact path `/api/meta-events` (20 requests per IP per data center in 10 seconds, 10-second block). Check the persisted expression before changing anything. Do not run burst checks while measurement is on. In a fresh browser with no approved regions verify no Calendly or Meta network contact on idle, hover or focus before consent, including on `/privacy`. A regional default must not preload Calendly. A direct calendar visit is a third-party navigation, not permission for BTS to measure.

Run `node --test scripts/meta-config.test.mjs scripts/privacy-policy.test.mjs` offline. To check the positive production path as well, supply only META_PIXEL_ID and CALENDLY_BTS_EVENT_TYPE_ID from the approved destinations. Never use production credentials for this test. Build with `npm run build`, then run `node scripts/meta-smoke.mjs` (loopback + synthetic providers, expected injected 503 retry). Use scripts/booking-smoke.mjs against a local build with AUDIT_URL set and tracking off to check actual Calendly rendering without submitting. No live tokens needed. The loopback fixture requires a non-BTS Pixel and a test code.

Only with owner authorization, validate a real event pair and an approved booking in Events Manager. Check no request before consent under the strict default, after decline or with GPC; compare Pixel eventID vs CAPI event_id and exact names in the same dataset; confirm one counted Schedule, no PII in URLs or custom data, no duplicates on reopen. Test direct fallback separately. Check Diagnostics, deduplication, coverage, freshness and Event Match Quality **per event** after sufficient real traffic, prioritizing Schedule. No EMQ guarantee or fabricated match keys.

References: [Meta matching](https://developers.facebook.com/docs/meta-pixel/advanced/advanced-matching/), [customer fields](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/customer-information-parameters/), [click and browser IDs](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/fbp-and-fbc/), [deduplication](https://developers.facebook.com/docs/marketing-api/conversions-api/deduplicate-pixel-and-server-events/), [Calendly messages](https://help.calendly.com/hc/en-us/articles/31618265722775-Advanced-Calendly-embed-for-developers).
