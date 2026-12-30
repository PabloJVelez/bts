// A Worker route, not a custom domain. No route is bound by the checked-in config.
// Only Cloudflare request metadata can supply a location. Never use client headers.
const site = "https://behindthesaute.com";
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");

async function sign(secret, message) {
  const bytes = Uint8Array.from(secret.match(/../g), part => parseInt(part, 16));
  const key = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

// Authenticate the BTS origin hop independently of GPC and state eligibility.
// Never treat a valid transport signature as permission to measure ads.
export async function originProof(request, secret, now = Date.now()) {
  const url = new URL(request.url);
  if (url.origin !== site || typeof secret !== "string" || !/^[a-f0-9]{64}$/.test(secret)) return null;
  const prefix = "origin-v1." + Math.floor(now / 1000);
  const method = request.method === "HEAD" ? "GET" : request.method;
  return prefix + "." + await sign(secret, [site, method, url.pathname, prefix].join("\n"));
}

/**
 * This format intentionally omits IP, cookies, query parameters, IDs and request bodies.
 * The origin keeps the only policy allowlist. A signed location is NOT permission.
 */
export async function locationProof(request, secret, now = Date.now()) {
  const url = new URL(request.url);
  const { country, regionCode, isEUCountry } = request.cf ?? {};
  const gpc = request.headers.get("sec-gpc");
  if (url.origin !== site || (gpc !== null && gpc !== "0") || isEUCountry === "1" ||
      country !== "US" || typeof regionCode !== "string" || !/^[A-Z]{2}$/.test(regionCode) ||
      typeof secret !== "string" || !/^[a-f0-9]{64}$/.test(secret)) return null;
  const page = request.method === "GET" && /^\/(?:_root\.data|(?:privacy|terms|cancellation-policy|security)(?:\.data)?)?$/.test(url.pathname);
  const relay = request.method === "POST" && url.pathname === "/api/meta-events";
  if (!page && !relay) return null;
  const prefix = "v1.US-" + regionCode + "." + Math.floor(now / 1000);
  const payload = [site, request.method, url.pathname, prefix].join("\n");
  return prefix + "." + await sign(secret, payload);
}

export default {
  async fetch(request, env) {
    const headers = new Headers(request.headers);
    headers.delete("x-bts-edge-auth"); // Never forward the previous shared-key header.
    headers.delete("x-bts-geo");
    headers.delete("cf-region-code");
    headers.delete("x-bts-origin");
    const [access, proof] = await Promise.all([
      originProof(request, env.META_PRIVACY_EDGE_KEY),
      locationProof(request, env.META_PRIVACY_EDGE_KEY).catch(() => null),
    ]);
    if (access) headers.set("x-bts-origin", access);
    if (proof) headers.set("x-bts-geo", proof);
    // Never follow a redirect with an origin-only header or issue a second subrequest.
    const response = await fetch(new Request(request, { headers, redirect: "manual" }));
    if (!response.headers.has("x-bts-origin") && !response.headers.has("x-bts-geo") && !response.headers.has("x-bts-edge-auth")) return response;
    const clean = new Response(response.body, response);
    clean.headers.delete("x-bts-origin");
    clean.headers.delete("x-bts-geo");
    clean.headers.delete("x-bts-edge-auth");
    return clean;
  },
};
