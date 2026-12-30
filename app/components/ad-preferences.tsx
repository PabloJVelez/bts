import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouteLoaderData } from "react-router";
import type { loader } from "~/root";
import { permitsMeasurement, type AdDecision } from "~/lib/privacy-policy.js";
import { chooseAds, preference, startMeasurement } from "~/lib/meta.client";

const adPrivacyHref = "/privacy#ad-privacy";

export function AdPreferences() {
  const { ads, policy, simpleChoice } = useRouteLoaderData<typeof loader>("root") ?? {
    ads: null, policy: { gpc: true, regional: false }, simpleChoice: false,
  };
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState<AdDecision>();
  const [expanded, setExpanded] = useState(false);
  const [available, setAvailable] = useState(false);
  const enabled = permitsMeasurement(choice);
  // Only an undecided visitor with tracking off can see the shorter invitation.
  // A saved choice always has the full controls, including one-click withdrawal.
  const invite = simpleChoice && choice === "pending";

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

  // Homepage only. Reuse the footer's live preference and withdrawal handler,
  // not a second measurement instance or a second copy of consent state.
  const notice = choice === "regional" ? document.getElementById("regional-ad-notice") : null;

  function openChoices() {
    setExpanded(false);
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
      {notice && createPortal(
        <p className="mt-3 text-sm leading-6 text-foreground">
          We share activity with <a href={adPrivacyHref} className="underline underline-offset-4">Meta for ads</a>.{" "}
          <button type="button" onClick={() => decide(false)} className="inline-flex min-h-9 cursor-pointer items-center font-medium underline underline-offset-4">
            Opt out
          </button>
        </p>,
        notice,
      )}
      {enabled && (
        <a href={adPrivacyHref} className="text-sm font-medium text-footer-foreground underline underline-offset-4 hover:text-primary">
          Meta ad sharing
        </a>
      )}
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
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-background p-5 text-left text-sm leading-relaxed text-foreground shadow-xl backdrop:bg-black/50"
      >
        <div className="-mt-2 flex items-center justify-between gap-2">
          <h2 id="privacy-choices-title" className="font-serif text-2xl font-semibold">
            {invite ? "Cookies & Privacy" : "Privacy Choices"}
          </h2>
          <button type="button" aria-label="Close" title={invite ? "Close without accepting" : undefined} className="-mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-secondary" onClick={() => dialog.current?.close()}>
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        {choice === "gpc" ? (
          <p className="mt-1 text-balance">Global Privacy Control keeps Meta ad tracking off.</p>
        ) : invite ? (
          <p className="mt-1 text-balance">Allow Meta to use cookies and your activity to measure and personalize ads?</p>
        ) : (
          <p className="mt-1 text-balance">
            {enabled
              ? "Meta can use your activity to measure and target ads."
              : "Share your activity with Meta to measure and target ads?"}
          </p>
        )}
        {choice === "regional" && (
          <p className="mt-2">On by default in your region. Decline to opt out.</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-4 text-xs">
          {choice !== "gpc" && (
            <button
              type="button"
              className="flex min-h-11 cursor-pointer items-center gap-1 hover:underline"
              aria-expanded={expanded}
              aria-controls="privacy-choices-details"
              onClick={() => setExpanded(!expanded)}
            >
              {invite ? "Learn more" : "Details"} <ChevronDown aria-hidden="true" size={14} className={expanded ? "rotate-180" : ""} />
            </button>
          )}
          <a
            href={adPrivacyHref}
            aria-label="Privacy Policy"
            onClick={() => dialog.current?.close()}
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            {invite ? "Privacy" : "Privacy Policy"}
          </a>
          {choice !== "gpc" && <span className="ml-auto text-muted-foreground">Tracking {enabled ? "on" : "off"}</span>}
        </div>
        {choice !== "gpc" && (
          <>
            <div id="privacy-choices-details" hidden={!expanded} className="mb-4 space-y-2 text-sm">
              <p>When tracking is on, Meta receives page URLs, visits, clicks, booking activity, your IP address, and browser and click IDs.</p>
              <p>If you opt in, we may also send Meta a hashed booking email and load Calendly’s Meta and Google scripts when you hover over or focus a booking button.</p>
              <p>{invite ? "Close to leave tracking off, or choose Keep off to save that choice." : "Decline stops future sharing on this browser."} You can book either way.</p>
            </div>
            <div className={invite && !expanded ? "mt-1 grid" : "mt-1 grid grid-cols-2 gap-3"}>
              {(!invite || expanded) && (
                <button className="min-h-11 cursor-pointer rounded-lg border border-foreground/40 hover:bg-secondary" type="button" onClick={() => decide(false)}>
                  {invite ? "Keep off" : "Decline"}
                </button>
              )}
              <button className="min-h-11 cursor-pointer rounded-lg border border-foreground/40 hover:bg-secondary" type="button" onClick={() => decide(true)}>
                {invite ? "Accept" : "Allow"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
