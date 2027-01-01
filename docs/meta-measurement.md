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

There is no automatic banner or booking consent prompt. The footer **Privacy Choices** dialog shows the current setting, whether it is a regional default, and normally offers Allow and Decline. When sharing is enabled, the adjacent **Meta ad sharing** link leads directly to the same explanation and withdrawal instructions as the dialog’s privacy link. Booking does not require ad measurement. This is a first-party implementation, not a legal determination of where default-on advertising is permitted.

1. The measurement switch and valid destination configuration are required. The browser checks the site origin and landing URL. The server independently evaluates each event using its own headers, cookies and origin checks, never a policy supplied in the event body.
2. Global Privacy Control wins over every choice and region. Either `navigator.globalPrivacyControl` or `Sec-GPC: 1` suppresses browser activity and the browser's relay call. The server checks the HTTP signal independently.
3. An explicit Decline keeps both channels off; an explicit Allow enables measurement. Only an explicit Allow enables scheduler warming on homepage booking intent and email matching on a verified Schedule.
4. With no choice, require opt-in everywhere except an explicitly approved region with trusted edge data. A regional default permits the normal Pixel and CAPI event pair and 90-day matching identifiers, **not** a consent record. Never infer Allow from a visit, booking, dialog close or regional eligibility.

The first-party `bts_ads` cookie stores `v2.allow.<epoch-ms>` or `v2.deny.<epoch-ms>` for up to 180 days, only on a visitor action. Existing `bts_ads_v1` choices work until their original expiry or replacement. Invalid, stale or conflicting records fail closed. This is a per-browser preference, not a server-side consent ledger. A cleared or expired cookie leaves no remembered choice. Withdrawal removes matching cookies and reloads if needed to unload third-party code; it cannot recall events already sent.

### Regional decision, 2026-12-30 UTC

The operator requested automatic measurement where permitted, superseding the earlier layout-only decision. Limit this release to the three reviewed states below. Runtime only on the BTS production apex: `META_PRIVACY_MODE=regional`, `META_OPT_OUT_REGIONS=US-TX,US-MN,US-NE`, `BTS_REQUIRE_EDGE=true`. Leave the simplified layout unset and the fallback opt-in. Require preflight counts 3 and 0 respectively. The homepage puts a direct disclosure and one-click Opt out near the first booking CTA for regional defaults. The footer still offers Decline. Changing the regional list never converts a default into an affirmative choice.

Basis: the operator confirmed SBA small-business status including affiliates. Each state's small-business exception retains the restriction on selling sensitive data without prior consent:

- [Texas §541.002(a)(3) and §541.107](https://tcss.legis.texas.gov/resources/BC/htm/BC.541.htm)
- Minnesota [§325M.12 subd. 2(a)(19)](https://www.revisor.mn.gov/statutes/cite/325M.12) and [§325M.17](https://www.revisor.mn.gov/statutes/cite/325M.17)
- Nebraska [§87-1103](https://nebraskalegislature.gov/laws/statutes.php?statute=87-1103) (federal act as of Jan 1, 2024) and [§87-1118](https://nebraskalegislature.gov/laws/statutes.php?statute=87-1118)

Treat sharing as potentially targeted advertising and a sale, not just anonymous analytics. Do not rely on a B2B exclusion or Meta acting solely as a processor. No Limited Data Use claim or change on either channel. [Meta terms](https://www.facebook.com/legal/technology_terms) and [state terms](https://www.facebook.com/legal/terms/state-specific) require prominent disclosure and applicable permissions. See /privacy#ad-privacy. No sensitive, child or private client data, booking answers or email matching under regional defaults. Keep campaign values and referring URLs free of personal data. The signed state is a network hint, not proof of residence or age. Benefits are attribution and fewer unknown outcomes; risks include cross-site matching, misclassification and irreversible disclosure before withdrawal. Use opt-in if eligibility, terms, campaign content or audience changes. This is an operational assessment, not a legal certification.

Rollback: return to opt-in mode, unset the automatic list and restore only the previous layout setting below, then redeploy. Confirm counts 0 and 3, untouched signed origin, no first-visit events and functioning opt-out. For a live calendar check on a network known to match, use `EXPECT_REGIONAL_ADS=true` with booking-smoke.mjs to intercept PageView and BookingOpened, not send them.

**Safe staging settings** (runtime only, no regions enabled):

```dotenv
META_PRIVACY_MODE=regional
META_DEFAULT_POLICY=opt-in
META_OPT_OUT_REGIONS=
META_SIMPLE_CHOICE_REGIONS=
```

- Unset mode or `opt-in` keeps the existing strict default. Only `regional` reads an approval list. The fallback can only be `opt-in`. The comma-separated allowlist accepts exact uppercase US state or DC codes in `US-XX` form, no country-wide values or wildcards. A supported identifier is not an approval. Keep the list empty until the owner has reviewed applicable notice, opt-out and legal requirements and recorded the decision and review date for each region.

### Optional first-visit layout (off unless explicitly configured)

Only the footer dialog changes. In a configured state, a visitor without a saved decision sees **Accept**, **Learn more**, the privacy link and a close button. Close and Escape do not save a choice or start tracking. **Learn more → Keep off** saves a denial. **Accept** saves the existing explicit Allow. A saved choice restores the full controls, including direct withdrawal. GPC still overrides both layouts.

The operator-approved layout scope on December 30, 2026 is **Texas, Minnesota and Nebraska**. This is a presentation decision, not legal clearance or approval of any default-on tracking. A signed state hint approximates network location, not residence. Do not add a new state without reviewing local requirements, provider terms and the extra interaction to save a refusal.

- **Runtime:** `META_SIMPLE_CHOICE_REGIONS=US-TX,US-MN,US-NE` or a subset, `BTS_REQUIRE_EDGE=true`, opt-in mode (including unset) and no default-on list. Never use `META_OPT_OUT_REGIONS` to change buttons. Run `node scripts/meta-preflight.mjs` and require zero default-on entries plus the intended simplified entry count. Unrecognized states, empty elements, missing edge verification, bad keys or mixing with regional defaults invalidate the whole layout list.
- **Rollback:** clear or unset only the layout list, roll the app and verify the full controls. This does not erase saved preferences or change the advertising policy. Keep the signed origin and existing opt-in gates intact.
- **Verification:** the signed fixture covers 50 states and DC for all eight subsets. The browser suite checks the three layouts against GPC, dialog dismissal, disclosure navigation, booking without tracking, persisted choices, matched events and withdrawal. No test grants consent.

## Trusted location and rollout boundaries

A regional default is an advertising decision, not evidence of consent. Keep the state list **empty** until owner review. Treat IP-derived location as an approximation, not a residence, age or business-context check. Unknown locations and unsupported jurisdictions require explicit opt-in. Keep the global off switch independent.

### Request path

1. The Worker reads only Cloudflare's [request metadata](https://developers.cloudflare.com/workers/runtime-apis/request/#incomingrequestcfproperties) for the location, never a client-supplied geography header. It ignores unsupported methods, routes, hosts, missing metadata and requests with a privacy signal. It signs US state hints only for BTS pages, root/route loader data and the exact event endpoint. The browser's GPC check runs separately.
2. It removes any incoming private proof headers, sends only a short-lived, route-bound HMAC proof to the origin, refuses to follow redirects and strips any echoed proof headers. The proof contains a state and timestamp, never an IP, cookie, query, event or personal identifier. The signing key does not travel with requests. Do not log the proof or header values. This is a short-lived location hint, not authentication of the visitor; do not use it as a login, consent record or access token.
3. The server checks the host, method, path, timestamp (30 seconds, at most 5 seconds future skew), state allowlist and signature. A missing, stale or invalid proof always leaves the default off. Static header secrets from the prior design do not enable tracking. The browser receives boolean decisions, not a state code or proof. A region-specific layout can indirectly reveal that a coarse location matched. Do not log those decisions as audience data. The relay re-evaluates each request; it cannot rely on the earlier page decision.

### Release sequence (requires authorization)

- Review [Meta's Business Tools Terms](https://www.facebook.com/legal/technology_terms), [State-Specific Terms](https://www.facebook.com/legal/terms/state-specific) and the jurisdictions in scope. Record applicability, disclosures and opt-out mechanisms, matching and Limited Data Use decisions for both channels, and any required assessment **before** activating a region. Review previous permissions if purposes change. Changing copy is not retroactive consent.
- Stage the server with explicit opt-in and no approved regions. Check the effective date, footer and privacy text. Verify the running image, no-store responses and disabled regional count. No changes to the client-IP forwarding setting, ad budget, account or DNS are necessary.
- Verify the origin certificate and restrict origin traffic to this zone's trusted path. Use [Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) for the BTS hostname and require authenticated origin requests via the BTS Worker. Do not change zone-wide TLS, the shared proxy or the host firewall as a shortcut. Preserve renewal, health checks and the existing POST rate limit. Exclude private headers from access logs, traces and other upstreams.
- The Worker config in `edge/wrangler.jsonc` binds **no routes**, preview URLs or public workers.dev domain. Use a new random 32-byte secret encoded as 64 lowercase hex characters in both a Worker secret and the production-only origin runtime setting `META_PRIVACY_EDGE_KEY`, never a build argument, preview, repository file or plaintext variable in source. Verify matching privately. Do not configure secret forwarding in request transforms.
- Only after approval, attach the Worker as a **route** on the existing proxied `https://behindthesaute.com/*`, not a custom domain or wildcard subdomain. Check current route precedence, request limits, redirect handling and cache bypass. No staging traffic may reach the production relay. Verify on an isolated fixture before a separately approved state rollout. Do not use fabricated visitor headers, ad events or appointments to validate production.
- The Worker signs all HTTPS origin requests independently of the optional state hint, using a separate message prefix. The application checks host, path, method and the short timestamp window before serving content, including static files. No access keys, proofs or hints belong in logs. GPC removes the hint but must not affect access. TLS ends at the BTS reverse proxy; ACME HTTP validation is handled upstream.
- Stage the key with BTS_REQUIRE_EDGE unset. For an operator test send a random 16-byte hex X-BTS-Probe to the homepage, root loader or the empty consentless event endpoint. A keyed X-BTS-Receipt confirms authenticated arrival, hint presence, GPC and regional decision without returning a location. Only after successful checks set BTS_REQUIRE_EDGE=true at runtime, roll the same image, and verify unsigned origin access rejects requests. The Worker route is operated separately; do not sync an empty routes array over the live configuration. Monitor Workers request quotas because origin access is deliberately fail-closed.
- Emergency rollback: clear the approval list or switch to opt-in and restart all replicas. To detach the Worker, first switch off BTS_REQUIRE_EDGE and roll all replicas with regional defaults off. Verify availability before removing only the BTS route; never fall back to trusting caller headers. Use the independent measurement switch to stop both channels, then reload open clients. Rotate keys if a credential or log is exposed.

### Offline checks

Run `node --test scripts/meta-config.test.mjs scripts/privacy-policy.test.mjs scripts/edge-guard.test.mjs`, then the built-site smoke suite described below. If the Cloudflare runtime is available, `workerd test edge/runtime-test.capnp suite` exercises the actual module in memory with synthetic metadata and a stub origin, without Cloudflare credentials or external requests. Passing mocks does not verify the live provider, origin restrictions or account permissions.

## Coolify rollout (requires owner approval)

Release the booking privacy changes with measurement still off. The calendar must not load on idle, including on legal pages. Without an explicit ad choice, including under regional defaults, opening the dialog offers an explicit calendar-only choice that does not grant advertising consent. Decline and GPC offer an external link and email without an embedded frame. On the homepage, opted-in visitors can warm the scheduler on booking intent. External bookings are not measured. Confirm the privacy policy effective date against the actual publication date.

1. Build with the existing Coolify Dockerfile settings. First release with META_MEASUREMENT_ENABLED=false. Check the homepage and scheduler, no Pixel requests, and a 404 for POST /api/meta-events. Do not submit a booking.
2. Set these **runtime-only** variables on the BTS web service, not the builder, preview environment or client. Never put credentials in source, build args, VITE_ variables, logs or chat.

   - META_SITE_ORIGIN=https://behindthesaute.com
   - META_PIXEL_ID from the approved website dataset (keep as a string)
   - CALENDLY_BTS_EVENT_TYPE_ID from the active scheduling event type (pmltechpile/behind-the-saute-30-minute-chef-walkthrough, not an appointment ID)
   - META_CAPI_TOKEN and CALENDLY_API_TOKEN as server secrets. A token in a separate gateway is not injected into the website. Limit Calendly access to the required scheduled event and invitee reads. Do not enable META_TEST_EVENT_CODE: it is rejected in production. Test codes do not isolate real events.

3. Check Coolify's preview scope separately: new production entries can be mirrored even when preview deployments are disabled. In the newly deployed container, use `node scripts/meta-preflight.mjs` with the switch off. Exit 0 means the required settings are present and the public IDs match, **not** that either provider accepted the credentials. Errors name only the keys. Missing or invalid core provider settings keep both channels disabled. Confirm the regional count is zero unless a separate rollout was approved.
4. Before enabling, review the privacy text and effective date. Rate-limit POST /api/meta-events at the edge; local replay and volume limits are per process. Exclude bodies, sensitive headers and provider responses from logs. Honor private/no-store for HTML and loader data. META_TRUST_CF_IP defaults off. Only enable after confirming direct origin access is blocked and the proxy overwrites CF-Connecting-IP. Never substitute a proxy IP.
5. Enable only with separate authorization: set META_MEASUREMENT_ENABLED=true and restart/redeploy with the new runtime settings. Repeat preflight. Use a fresh browser to verify consent, denial, Global Privacy Control and withdrawal. To roll back, set the switch to false and restart all replicas. Verify a fresh page and disabled POST again. Previously open tabs must reload to unload the Pixel.

## Validation before any spend

Cloudflare: verify the zone rate limit is enabled for the apex host, POST method and exact path `/api/meta-events` (20 requests per IP per data center in 10 seconds, 10-second block). Check the persisted expression before changing anything. Do not run burst checks while measurement is on. In a fresh browser with no approved regions verify no Calendly or Meta network contact on idle, hover or focus before consent, including on `/privacy`. A regional default must not preload Calendly. A direct calendar visit is a third-party navigation, not permission for BTS to measure.

Run `node --test scripts/meta-config.test.mjs scripts/privacy-policy.test.mjs scripts/edge-guard.test.mjs` offline. To check the positive production path as well, supply only META_PIXEL_ID and CALENDLY_BTS_EVENT_TYPE_ID from the approved destinations. Never use production credentials for this test. Build with `npm run build`, then run `node scripts/meta-smoke.mjs` (loopback + synthetic providers, expected injected 503 retry). Use scripts/booking-smoke.mjs against a local build with AUDIT_URL set and tracking off to check actual Calendly rendering without submitting. No live tokens needed. The loopback fixture requires a non-BTS Pixel and a test code.

Only with owner authorization, validate a real event pair and an approved booking in Events Manager. Check no request before consent under the strict default, after decline or with GPC; compare Pixel eventID vs CAPI event_id and exact names in the same dataset; confirm one counted Schedule, no PII in URLs or custom data, no duplicates on reopen. Test direct fallback separately. Check Diagnostics, deduplication, coverage, freshness and Event Match Quality **per event** after sufficient real traffic, prioritizing Schedule. No EMQ guarantee or fabricated match keys.

References: [Meta matching](https://developers.facebook.com/docs/meta-pixel/advanced/advanced-matching/), [customer fields](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/customer-information-parameters/), [click and browser IDs](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/fbp-and-fbc/), [deduplication](https://developers.facebook.com/docs/marketing-api/conversions-api/deduplicate-pixel-and-server-events/), [Calendly messages](https://help.calendly.com/hc/en-us/articles/31618265722775-Advanced-Calendly-embed-for-developers).
