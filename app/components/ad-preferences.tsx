import { useEffect, useRef, useState } from "react";
import { useRouteLoaderData } from "react-router";
import type { loader } from "~/root";
import { permitsMeasurement, type AdDecision } from "~/lib/privacy-policy.js";
import { chooseAds, preference, startMeasurement } from "~/lib/meta.client";

export function AdPreferences() {
  const { ads, policy } = useRouteLoaderData<typeof loader>("root") ?? { ads: null, policy: { gpc: true, regional: false } };
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState<AdDecision>();
  const [available, setAvailable] = useState(false);
  const enabled = permitsMeasurement(choice);

  useEffect(() => {
    setAvailable(!!ads && location.origin === ads.origin);
    const refresh = () => setChoice(preference(policy));
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [ads?.origin, policy.gpc, policy.regional]);

  useEffect(() => {
    // Switching from a regional default to explicit Allow isn't a second visit.
    if (available && ads && enabled) return startMeasurement(ads.pixel, policy);
  }, [ads?.pixel, policy.gpc, policy.regional, available, enabled]);

  if (!available) return null;

  function openChoices() {
    setChoice(preference(policy));
    dialog.current?.showModal();
  }

  function decide(allow: boolean) {
    if (preference(policy) === "gpc") {
      setChoice("gpc");
      return;
    }
    dialog.current?.close();
    chooseAds(allow);
    setChoice(preference(policy));
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={openChoices}
        className="cursor-pointer text-sm font-medium text-footer-foreground underline underline-offset-4 hover:text-primary"
      >
        Privacy Choices
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="privacy-choices-title"
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-background p-6 text-left text-sm leading-relaxed text-foreground shadow-xl backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="privacy-choices-title" className="font-serif text-2xl font-semibold">Privacy Choices</h2>
          <button type="button" className="min-h-11 cursor-pointer underline underline-offset-4" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {choice === "gpc" ? (
          <p className="mt-3">Meta ad measurement is off because your browser signals Global Privacy Control. You can still book a call.</p>
        ) : (
          <>
            <p className="mt-3 font-semibold">Meta ad measurement is {enabled ? "on" : "off"}.</p>
            {choice === "regional" && (
              <p className="mt-2">Measurement is on by default in your region. Select Decline to opt out.</p>
            )}
            <p className="mt-2">
              When on, we share visits, demo clicks, scheduling activity, page URLs, browser and click IDs and IP address with Meta.
              Meta can use this information to measure, target and deliver ads. Select Decline to stop future sharing by BTS on this browser.
            </p>
            <p className="mt-2">
              Only if you choose Allow may we share a hashed booking email and load Calendly’s Meta and Google scripts on hover or focus.
            </p>
            <p className="mt-2">You can book either way and change your choice here anytime.</p>
          </>
        )}
        <a href="/privacy" className="mt-3 inline-block underline underline-offset-4">Privacy Policy</a>
        {choice !== "gpc" && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button className="min-h-11 cursor-pointer rounded-lg border border-foreground/40 hover:bg-secondary" type="button" onClick={() => decide(false)}>Decline</button>
            <button className="min-h-11 cursor-pointer rounded-lg border border-foreground/40 hover:bg-secondary" type="button" onClick={() => decide(true)}>Allow</button>
          </div>
        )}
      </dialog>
    </>
  );
}
