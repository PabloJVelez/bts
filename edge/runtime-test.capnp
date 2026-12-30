# Synthetic Worker secret and in-memory origin only. No public listener.
using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
 services = [
  ( name="suite", worker=(
    compatibilityDate="2026-06-01", modules=[(name="suite.mjs",esModule=embed "tests/suite.mjs")],
    bindings=[(name="EDGE", service="edge")],globalOutbound="origin"
  )),
  ( name="edge", worker=(
    compatibilityDate="2026-06-01", modules=[(name="privacy-worker.mjs",esModule=embed "privacy-worker.mjs")],
    bindings=[(name="META_PRIVACY_EDGE_KEY", text="dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd")],globalOutbound="origin"
  )),
  ( name="origin", worker=(compatibilityDate="2026-06-01",modules=[(name="origin.mjs",esModule=embed "tests/origin.mjs")]))
 ]
);
