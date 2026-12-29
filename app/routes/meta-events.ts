import { receiveMetaEvent } from "~/lib/meta.server";

export async function action({ request }: { request: Request }) {
  const status = request.method === "POST" ? await receiveMetaEvent(request) : 405;
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}
