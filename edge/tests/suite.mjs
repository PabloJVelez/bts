export default {
 async test(controller,env) {
  const site="https://behindthesaute.com";
  for (const [path,cf,gpc,want] of [
    ["/",{country:"US",regionCode:"TX"},null,true],
    ["/api/meta-events",{country:"US",regionCode:"TX"},null,true],
    ["/api/meta-events",{country:"US",regionCode:"TX"},"1",false],
    ["/",{country:"CA",regionCode:"TX"},null,false],
    ["/",{},null,false],
    ["/assets/index.js",{country:"US",regionCode:"TX"},null,false],
  ]){
    const method=path==="/api/meta-events"?"POST":"GET";
    const headers={"x-bts-origin":"untrusted","x-bts-geo":"untrusted","x-bts-edge-auth":"untrusted"};
    if(gpc)headers["sec-gpc"]=gpc;
    const body=method==="POST"?"{}":undefined;
    const res=await env.EDGE.fetch(site+path,{method,headers,body,cf,redirect:"manual"});
    if(res.headers.get("x-bts-origin")||res.headers.get("x-bts-geo")||res.headers.get("x-bts-edge-auth")) throw Error("echoed internal header");
    const out=await res.text();
    if(out!==JSON.stringify([method,body||"",want,gpc])) throw Error("unexpected outcome "+path+" "+out);
  }
 }
};
