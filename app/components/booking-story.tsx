"use client";

import { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { WalkthroughButton } from "~/components/walkthrough-button";
import { Button } from "~/components/ui/button";
import { useMediaQuery } from "~/components/use-media-query";
import { DEMO_STOREFRONT_URL } from "~/lib/demo-storefront";

// One example throughout. See docs/landing-media.md for the original screens.
const scenes = [
  {
    id: "menu",
    view: "Guest menu",
    title: "A guest explores your menus.",
    line: "You share one link. Olivia picks your three-course Coastal Italian menu.",
    image: "/images/booking/menu.png",
    frame: "aspect-[358/326]",
    alt: "The Coastal Italian menu with three courses and three signature dishes",
    start: 0,
  },
  {
    id: "estimate",
    view: "Guest request",
    title: "A price for eight.",
    line: "At $95 per guest, Olivia sees a $760 estimate before she sends the request.",
    image: "/images/booking/estimate.png",
    frame: "aspect-[280/173]",
    alt: "Plated dinner estimate: $95 per person, $760 for eight guests",
    start: 0.22,
  },
  {
    id: "review",
    view: "Chef dashboard",
    title: "You decide.",
    line: "Review the date, menu and headcount. The request stays pending until you accept or decline.",
    image: "/images/booking/review.png",
    frame: "aspect-[390/264] object-top",
    alt: "Olivia’s pending event with controls to accept or reject her request",
    start: 0.46,
  },
  {
    id: "payment",
    view: "Guest email",
    title: "Your guest gets a payment link.",
    line: "After approval, the email shows the $380 deposit and a link to buy four tickets.",
    image: "/images/booking/payment.png",
    frame: "aspect-[380/317]",
    alt: "Payment email with the dinner total, minimum deposit and purchase link",
    start: 0.7,
  },
  {
    id: "agenda",
    view: "Chef calendar",
    title: "Plan the dinner.",
    line: "Olivia’s dinner is confirmed for 5 PM. Check payment status and plan prep and travel in your dashboard.",
    image: "/images/booking/agenda.png",
    // Frame the agenda entry, not the app toolbar or unused calendar space.
    frame: "aspect-[390/106] object-[50%_54.3%]",
    alt: "Olivia’s dinner listed as confirmed on December 29 at 5 PM",
    start: 0.88,
  },
] as const;

type Scene = (typeof scenes)[number];

function useSpaceLikeScroll(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    const lenis = new Lenis({
      lerp: 0.09,
      smoothWheel: true,
      touchMultiplier: 1.1,
      wheelMultiplier: 0.9,
    });

    let frame = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    };

    frame = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
    };
  }, [enabled]);
}

function Capture({ scene }: { scene: Scene }) {
  return (
    <img
      src={scene.image}
      alt={scene.alt}
      className={`block w-full rounded-xl object-cover ${scene.frame}`}
      loading="lazy"
      decoding="async"
      draggable={false}
    />
  );
}

function sceneAt(value: number) {
  // Select the caption and its capture together, even if the visitor stops mid-scroll.
  return scenes.reduce<Scene>((current, scene) => value >= scene.start ? scene : current, scenes[0]);
}

function Panel({ scene, active, progress }: { scene: Scene; active: boolean; progress: MotionValue<number> }) {
  const y = useTransform(progress, [scene.start, scene.start + 0.06], [16, 0]);
  return (
    <motion.div
      data-panel={scene.id}
      className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-xl shadow-xl"
      style={{ opacity: active ? 1 : 0, y }}
    >
      <Capture scene={scene} />
    </motion.div>
  );
}

function TimelineStage({ compact }: { compact: boolean }) {
  const target = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Scene>(scenes[0]);
  const { scrollYProgress } = useScroll({ target, offset: ["start start", "end end"] });
  const progress = useSpring(scrollYProgress, {
    stiffness: compact ? 130 : 170,
    damping: compact ? 32 : 38,
    restDelta: 0.0005,
  });

  useMotionValueEvent(progress, "change", (value) => setActive(sceneAt(value)));
  const step = scenes.indexOf(active) + 1;

  return (
    <div ref={target} className="relative h-[480svh]">
      <div className="sticky top-0 flex h-svh items-center justify-center overflow-hidden px-4 pt-14 sm:px-6 lg:px-8">
        <div className="mx-auto grid w-full max-w-[31rem] items-center gap-5 lg:max-w-5xl lg:grid-cols-2 lg:gap-16">
          <div className="rounded-2xl border border-white/15 bg-[#202024] p-3 sm:p-5 lg:order-last">
            <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3 text-xs font-medium text-white/80 sm:text-sm">
              <span>{active.view}</span>
              <span>Sample booking</span>
            </div>
            <div className="relative mx-auto mt-3 h-[min(36svh,22rem)] w-full max-w-[min(37svh,23rem)] lg:h-[min(53svh,26rem)] lg:max-w-[min(54svh,27rem)]">
              {scenes.map((scene) => (
                <Panel key={scene.id} scene={scene} active={scene === active} progress={progress} />
              ))}
            </div>
          </div>
          <div className="min-h-48 px-1 sm:min-h-52 lg:min-h-0">
            <div className="mb-3 flex items-center gap-3 text-sm font-medium tabular-nums text-[#f2a96f] lg:mb-5">
              <span>0{step} / 0{scenes.length}</span>
              <div className="flex gap-1.5">
                {scenes.map((scene) => (
                  <span key={scene.id} className={`h-1 w-6 rounded-full ${scene === active ? "bg-[#f2a96f]" : "bg-white/25"}`} />
                ))}
              </div>
            </div>
            <h3 className="font-serif text-2xl leading-tight font-semibold text-balance sm:text-3xl lg:text-5xl">{active.title}</h3>
            <p className="mt-3 text-base leading-relaxed text-pretty text-white/80 lg:mt-5 lg:text-lg">{active.line}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReducedMotionStory() {
  return (
    <div className="mx-auto grid max-w-6xl gap-5 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-3 lg:px-8">
      {scenes.map((scene, index) => (
        <article key={scene.id} className="rounded-2xl border border-white/15 bg-[#202024] p-4">
          <p className="text-sm font-medium text-[#f2a96f]">0{index + 1} / {scene.view}</p>
          <h3 className="mt-3 font-serif text-2xl font-semibold text-white">{scene.title}</h3>
          <p className="mt-3 mb-5 text-base leading-relaxed text-white/80">{scene.line}</p>
          <div className="mx-auto max-w-sm">
            <Capture scene={scene} />
          </div>
        </article>
      ))}
    </div>
  );
}

export function BookingStory() {
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce), (max-height: 735px)");
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  useSpaceLikeScroll(!reduceMotion);

  return (
    <section id="story" className="scroll-mt-16 relative bg-[#111114] text-white">
      <div className="sr-only">
        {scenes.map((scene) => (
          <p key={scene.id}>
            {scene.title} {scene.line}
          </p>
        ))}
      </div>

      <div className="px-4 pt-20 text-center sm:px-6 lg:px-8 lg:pt-28">
        <p className="text-xs font-medium uppercase text-[#f2a96f]">
          How it works
        </p>
        <h2 className="mx-auto mt-3 max-w-3xl font-serif text-4xl font-semibold leading-tight text-white sm:text-5xl">
          From the first message to dinner service.
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-white/62 sm:text-lg">
          Follow one sample booking through the guest menu, your dashboard and the payment email.
        </p>
      </div>

      <div aria-hidden="true">
        {reduceMotion ? <ReducedMotionStory /> : <TimelineStage compact={!isDesktop} />}
      </div>

      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 pb-20 sm:flex-row sm:flex-wrap sm:justify-center sm:px-6 lg:px-8 lg:pb-28">
        <WalkthroughButton className="bg-[#f2a96f] text-[#111114] hover:bg-[#f8c497]" />
        <Button
          variant="outline"
          asChild
          className="h-auto min-h-12 whitespace-normal border-white/40 bg-transparent py-3 text-white hover:bg-white/10 hover:text-white"
        >
          <a href={DEMO_STOREFRONT_URL} target="_blank" rel="noopener noreferrer">
            Explore a custom-quote guest site
          </a>
        </Button>
      </div>
    </section>
  );
}
