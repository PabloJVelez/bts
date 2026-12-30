import { useEffect, useRef, useState } from "react";
import { useRouteLoaderData } from "react-router";
import type { loader } from "~/root";
import { chooseAds, preference, startMeasurement } from "~/lib/meta.client";

export function AdPreferences() {
  const { ads, gpc } = useRouteLoaderData<typeof loader>("root") ?? { ads: null, gpc: true };
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState<string>();
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    setAvailable(!!ads && location.origin === ads.origin);
    setChoice(gpc ? "gpc" : preference());
  }, [ads, gpc]);

  useEffect(() => {
    if (available && ads && !gpc && choice === "allow") return startMeasurement(ads.pixel);
  }, [ads?.pixel, gpc, available, choice]);

  if (!available) return null;

  function openChoices() {
    setChoice(gpc ? "gpc" : preference());
    dialog.current?.showModal();
  }

  function decide(allow: boolean) {
    if (gpc || preference() === "gpc") {
      setChoice("gpc");
      return;
    }
    dialog.current?.close();
    chooseAds(allow);
    setChoice(preference());
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={openChoices}
        className="cursor-pointer text-footer-foreground underline underline-offset-4 hover:text-primary"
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
            <p className="mt-3 font-semibold">Meta ad measurement is {choice === "allow" ? "on" : "off"}.</p>
            <p className="mt-2">
              If you allow it, we share visits, demo clicks, booking activity, browser and click IDs, IP address and a hashed booking email with Meta to measure ads.
              Hovering over or focusing a booking button may also load Calendly’s Meta and Google scripts.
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
