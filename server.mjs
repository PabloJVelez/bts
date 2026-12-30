import path from "node:path";
import { fileURLToPath } from "node:url";
import compression from "compression";
import express from "express";
import { createRequestHandler } from "@react-router/express";
import { requireEdge } from "./app/lib/privacy-region.server.js";
import * as build from "./build/server/index.js";

const app = express();
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST;
const root = path.dirname(fileURLToPath(import.meta.url));
const clientDirectory = path.join(root, "build/client");

app.disable("x-powered-by");
app.use(requireEdge);

// Video seeking requires byte ranges. Serve media before compression and tell
// proxies not to transform the response so Range requests remain intact.
app.use(
  "/videos",
  express.static(path.join(clientDirectory, "videos"), {
    acceptRanges: true,
    maxAge: "4h",
    setHeaders(response) {
      response.setHeader("Cache-Control", "public, max-age=14400, no-transform");
    },
  }),
);

app.use(compression());
app.use(
  "/assets",
  express.static(path.join(clientDirectory, "assets"), {
    immutable: true,
    maxAge: "1y",
  }),
);
app.use(express.static(clientDirectory));
// Do not cache the per-request privacy decision in HTML or loader data.
app.use((_request, response, next) => {
  response.vary("Sec-GPC");
  response.vary("CF-IPCountry");
  response.vary("CF-Region-Code");
  response.setHeader("Cache-Control", "private, no-store");
  next();
});
app.all("*", createRequestHandler({ build, mode: process.env.NODE_ENV }));

const server = app.listen(port, host, () => {
  console.log(`[bts] http://${host || "localhost"}:${port}`);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => server.close());
}
