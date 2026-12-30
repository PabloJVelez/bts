export default {
 async fetch(r) {
    if(!/^origin-v1\.\d{10}\.[0-9a-f]{64}$/.test(r.headers.get("x-bts-origin")))throw Error("missing origin authentication");
    const proof=r.headers.get("x-bts-geo");
    if(r.headers.get("x-bts-edge-auth")) throw Error("legacy key forwarded");
    if(proof && !/^v1\.US-TX\.\d{10}\.[a-f0-9]{64}$/.test(proof))throw Error("malformed proof or forged value");
    const msg=JSON.stringify([r.method,await r.text(),!!proof,r.headers.get("sec-gpc")]);
    return new Response(msg,{headers:{"x-bts-origin":"echo","x-bts-geo":"echo","x-bts-edge-auth":"echo"}});
 }
}
