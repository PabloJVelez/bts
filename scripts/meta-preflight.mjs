// Read process env only; never imports application secrets into a build or calls providers.
import { measurementIssues, measurementEnabled } from "../app/lib/meta-config.server.js";
import { regionalConfig, simpleChoiceRegions } from "../app/lib/privacy-region.server.js";

const regional = regionalConfig();
const problems = [...measurementIssues({ productionOnly: true }), ...regional.issues];
const simpleChoice = simpleChoiceRegions().length;
if (process.env.META_SIMPLE_CHOICE_REGIONS && !simpleChoice) problems.push("META_SIMPLE_CHOICE_REGIONS");
if (problems.length) {
  console.error("Check runtime configuration:", problems.join(", "));
  process.exitCode = 1;
} else {
  console.log("BTS runtime configuration present; measurement is " + (measurementEnabled() ? "enabled" : "off"));
  console.log("Signed origin required:", process.env.BTS_REQUIRE_EDGE === "true");
  console.log("Regional default-on entries:", regional.approved.length);
  console.log("Simplified first-choice entries:", simpleChoice);
  console.log("This check does not validate credentials or send events.");
}
