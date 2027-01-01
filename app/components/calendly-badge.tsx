"use client";

import { useEffect, useRef, useState } from "react";
import { useLocation, useRouteLoaderData } from "react-router";
import type { loader } from "~/root";
import { bookingSignal, preference } from "~/lib/meta.client";

const CALENDLY_URL = "https://calendly.com/pmltechpile/behind-the-saute-30-minute-chef-walkthrough";
const PREPARE_EVENT = "bts:prepare-booking";
const OPEN_EVENT = "bts:open-booking";

/** Warm the actual scheduler on booking intent, without competing with page load. */
export function prepareCalendly() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PREPARE_EVENT));
}

export function openCalendlyPopup() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_EVENT));
}

/** One persistent scheduler, with an immediate, first-party loading/fallback UI. */
export function CalendlyBookingDialog() {
  const { ads, policy } = useRouteLoaderData<typeof loader>("root") ?? { ads: null, policy: { gpc: true, regional: false } };
  const { pathname } = useLocation();
  const [externalOnly, setExternalOnly] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string>();
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);

  function loadCalendar() {
    const url = new URL(CALENDLY_URL);
    url.searchParams.set("embed_domain", window.location.hostname);
    url.searchParams.set("embed_type", "Inline");
    setSrc(url.toString());
  }

  useEffect(() => {
    // The cross-origin scheduler can start its own analytics before it is visible.
    // A booking-only choice never writes an ad cookie or starts BTS measurement.
    const prepare = () => {
      const choice = preference(policy);
      const blocked = choice === "gpc" || choice === "deny";
      setExternalOnly(blocked);
      if (blocked) {
        setSrc(undefined);
        setReady(false);
      } else if (pathname === "/" && ads?.origin === location.origin && choice === "allow") {
        loadCalendar();
      }
    };
    const show = () => { prepare(); setOpen(true); bookingSignal("BookingOpened"); };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://calendly.com" || event.source !== frame.current?.contentWindow) return;
      if (["calendly.profile_page_viewed", "calendly.event_type_viewed", "calendly.date_and_time_selected", "calendly.event_scheduled"].includes(event.data?.event)) {
        setReady(true);
        if (!dialog.current?.open) return;
        if (event.data.event === "calendly.date_and_time_selected") bookingSignal("TimeSelected");
        if (event.data.event === "calendly.event_scheduled") {
          bookingSignal("Schedule", event.data.payload?.invitee?.uri);
        }
      }
    };
    window.addEventListener(PREPARE_EVENT, prepare);
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener("message", onMessage);
    return () => {
      setSrc(undefined);
      setReady(false);
      setSlow(false);
      window.removeEventListener(PREPARE_EVENT, prepare);
      window.removeEventListener(OPEN_EVENT, show);
      window.removeEventListener("message", onMessage);
    };
  }, [ads?.origin, policy.gpc, policy.regional, pathname]);

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  useEffect(() => {
    if (!open || !src || ready) return;
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, [open, src, ready]);

  return (
    <dialog
      ref={dialog}
      className={src ? "booking-dialog" : "booking-dialog booking-choice"}
      aria-hidden={!open}
      inert={!open}
      aria-labelledby="booking-title"
      onClose={() => setOpen(false)}
      onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}
    >
      <div className="booking-panel">
        <div className="booking-header">
          <div>
            <h2 id="booking-title">Your 30-minute BTS walkthrough</h2>
            {src && !ready && <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer">Open directly in Calendly ↗</a>}
          </div>
          <button type="button" autoFocus onClick={() => dialog.current?.close()} aria-label="Close booking">✕</button>
        </div>
        {!src && (
          <div className="space-y-4 p-5">
            <p>See how a guest request reaches your dashboard, then talk through setup and pricing.</p>
            <p className="text-sm text-[#514d47]">Choose a time with Calendly. Calendly may use cookies and load Meta and Google scripts. Your BTS ad choice won’t change.</p>
            <div className="flex flex-wrap items-center gap-4">
              {!externalOnly && <button type="button" className="min-h-11 rounded-lg bg-[#944d23] px-4 py-3 text-primary-foreground" onClick={loadCalendar}>Load Calendly here</button>}
              <a className="underline" href={CALENDLY_URL} target="_blank" rel="noopener noreferrer">Open directly in Calendly ↗</a>
            </div>
            <p className="text-sm">Prefer not to use Calendly? <a className="underline" href="mailto:pmltechpile@gmail.com?subject=BTS%20call">Schedule by email</a>.</p>
          </div>
        )}
        {src && !ready && (
          <p className="booking-status" role="status">
            {slow ? "Calendly is taking longer than usual. You can use the direct link above." : "Loading available times…"}
          </p>
        )}
        {src && <iframe ref={frame} src={src} referrerPolicy="no-referrer" title="Schedule a call with Behind the Sauté" className="booking-frame" loading="eager" />}
      </div>
    </dialog>
  );
}
