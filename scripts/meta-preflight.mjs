// Read process env only; never imports application secrets into a build or calls providers.
import { measurementIssues, measurementEnabled } from "../app/lib/meta-config.server.js";

const problems = measurementIssues({ productionOnly: true });
if (problems.length) {
  console.error("Check runtime configuration:", problems.join(", "));
  process.exitCode = 1;
} else {
  console.log("BTS runtime configuration present; measurement is " + (measurementEnabled() ? "enabled" : "off"));
  console.log("This check does not validate credentials or send events.");
}
