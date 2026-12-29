import { useEffect, useState } from "react";
import { useRouteLoaderData } from "react-router";
import type { loader } from "~/root";
import { chooseAds, preference, startMeasurement } from "~/lib/meta.client";

export function AdPreferences() {
  const { ads, gpc } = useRouteLoaderData<typeof loader>("root")!;
  const [choice, setChoice] = useState<string>();
  const [show, setShow] = useState(false);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!ads || location.origin !== ads.origin) {
      setAvailable(false);
      return;
    }
    setAvailable(true);
    const current = gpc ? "gpc" : preference();
    setChoice(current);
    setShow(!current && location.pathname === "/");
  }, [ads, gpc]);
  useEffect(() => {
    if (available && ads && !gpc && choice === "allow") return startMeasurement(ads.pixel);
  }, [ads?.pixel, gpc, available, choice]);
  if (!available) return null;

  function decide(allow: boolean) {
    chooseAds(allow);
    setChoice(preference());
    setShow(false);
  }
  return <>
    <button type="button" onClick={() => setShow(true)}>Ad preferences</button>
    {show && <aside aria-label="Ad preferences" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-xl border bg-background p-5 text-left text-sm text-foreground shadow-xl">
      {choice === "gpc" ? <>
        <p>Meta ad tracking is off because your browser signals Global Privacy Control.</p>
        <button type="button" className="mt-3 underline" onClick={() => setShow(false)}>Close</button>
      </> : <>
        <p>May we share visits, demo clicks, scheduling activity, browser and click IDs, IP address and a hashed booking email with Meta to measure ads? If you allow, hovering over or focusing a booking button can load Calendly and its Meta and Google scripts. You can book either way. Change your choice in Ad preferences. <a href="/privacy" className="underline">Privacy</a></p>
        <div className="mt-3 flex gap-3">
          <button type="button" className="rounded-lg border px-4 py-2" onClick={() => decide(false)}>Decline</button>
          <button type="button" className="rounded-lg border px-4 py-2" onClick={() => decide(true)}>Allow</button>
        </div>
      </>}
    </aside>}
  </>;
}
