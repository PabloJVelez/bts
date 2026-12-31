"use client";

import { useRef, useState } from "react";
import { useMediaQuery } from "~/components/use-media-query";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";

type StoryBeat = {
  role: "intro" | "question" | "answer";
  title: string;
  copy?: string;
  metric?: string;
  range: [number, number, number];
};

const storyBeats: StoryBeat[] = [
  {
    role: "intro",
    title: "One dinner. Too many messages.",
    range: [0, 0.06, 0.15],
  },
  {
    role: "question",
    title: "What if a guest messages me during service?",
    range: [0.13, 0.2, 0.3],
  },
  {
    role: "answer",
    title: "Send your menu link.",
    copy: "They can share the date, headcount and menu choice in",
    metric: "one request",
    range: [0.27, 0.35, 0.46],
  },
  {
    role: "question",
    title: "Can someone book my night without asking?",
    range: [0.43, 0.5, 0.59],
  },
  {
    role: "answer",
    title: "You have the final say.",
    copy: "Review the details and decide",
    metric: "which events to take",
    range: [0.56, 0.64, 0.74],
  },
  {
    role: "question",
    title: "Do I still need to text a payment link?",
    range: [0.71, 0.78, 0.87],
  },
  {
    role: "answer",
    title: "Keep the conversation personal.",
    copy: "Once you approve, your guest gets a",
    metric: "payment link by email",
    range: [0.83, 0.92, 1],
  },
];

// Reuse three rows only after the earlier message in that row has faded.
const dmBubbles = [
  { text: "Are you free Saturday?", row: 0, range: [0.04, 0.12, 0.38, 0.44] },
  { text: "How much for eight?", row: 1, range: [0.15, 0.23, 0.5, 0.56] },
  { text: "Can I see your menus?", row: 2, range: [0.26, 0.34, 0.62, 0.68] },
  { text: "What’s the deposit?", row: 0, range: [0.45, 0.53, 0.75, 0.81] },
  { text: "Can I hold the date?", row: 1, range: [0.57, 0.65, 0.85, 0.91] },
  { text: "Where do I pay?", row: 2, range: [0.69, 0.77, 0.94, 1] },
] as const;

function StoryCard({ beat, compact }: { beat: StoryBeat; compact: boolean }) {
  const isQuestion = beat.role === "question";
  const isAnswer = beat.role === "answer";
  const isIntro = beat.role === "intro";
  const titleSize = compact ? (isAnswer ? "text-xl" : "text-2xl") : "text-3xl sm:text-4xl";
  return (
    <motion.div
      initial={{ y: 12 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="absolute inset-x-0 bottom-0"
    >
      <div
        className={`mx-auto rounded-2xl border p-5 text-center text-white shadow-2xl shadow-black/30 sm:p-6 ${
          isIntro
            ? "max-w-3xl border-white/10 bg-[#09090b]"
            : isQuestion
              ? "max-w-2xl border-white/14 bg-[#242428]"
              : "max-w-2xl border-[#f2a96f]/35 bg-[#09090b]"
        }`}
      >
        <h3 className={`${titleSize} font-serif font-semibold leading-tight text-white`}>
          {isQuestion ? `“${beat.title}”` : beat.title}
        </h3>
        {isAnswer ? (
          <p className="mx-auto mt-3 max-w-xl text-base leading-snug text-white/80 sm:text-lg">
            {beat.copy}{" "}
            <span className="font-serif text-xl font-semibold text-[#f2a96f] sm:text-2xl">
              {beat.metric}
            </span>
            .
          </p>
        ) : null}
      </div>
    </motion.div>
  );
}

function StoryCarousel({
  progress,
  compact = false,
}: {
  progress: MotionValue<number>;
  compact?: boolean;
}) {
  // Never leave text half-faded when a visitor pauses mid-scroll.
  const [active, setActive] = useState(0);
  useMotionValueEvent(progress, "change", (value) => {
    const next = storyBeats.findIndex((beat) => value < beat.range[0]);
    setActive(next < 0 ? storyBeats.length - 1 : Math.max(0, next - 1));
  });
  const beat = storyBeats[active];
  if (!beat) return null;

  return (
    <div className={`absolute inset-x-0 z-30 ${compact ? "bottom-14 px-4" : "bottom-10 px-8 md:px-10"}`}>
      <div className="relative">
        <StoryCard key={beat.title} beat={beat} compact={compact} />
      </div>
    </div>
  );
}

function DmBubble({
  bubble,
  progress,
  compact,
}: {
  bubble: (typeof dmBubbles)[number];
  progress: MotionValue<number>;
  compact?: boolean;
}) {
  const opacity = useTransform(progress, (v) => v >= bubble.range[0] && v < bubble.range[3] ? 1 : 0);
  const y = useTransform(progress, [...bubble.range], [8, 0, 0, -8]);
  const offset = compact ? "5%" : "12%";
  const side = bubble.row === 1 ? { right: offset } : { left: offset };
  const top = 14 + bubble.row * 12;

  return (
    <motion.div
      style={{ opacity, y, ...side, top: `${top}%` }}
      className="absolute z-10 max-w-[90%] rounded-2xl border border-white/10 bg-white px-4 py-3 text-sm font-medium text-[#111114] shadow-md md:text-base"
      aria-hidden
    >
      {bubble.text}
    </motion.div>
  );
}

function BookingFlowStage({ progress, compact = false }: { progress: MotionValue<number>; compact?: boolean }) {
  const stageScale = useTransform(progress, [0, 0.12, 0.9, 1], compact ? [0.9, 1, 1, 0.96] : [0.84, 1, 1, 0.94]);
  const stageY = useTransform(progress, [0, 0.12, 0.9, 1], compact ? [28, 0, 0, -20] : [42, 0, 0, -32]);

  return (
    <motion.div
      style={{ scale: stageScale, y: stageY }}
      className="relative mx-auto h-[min(67svh,650px)] w-full max-w-[1120px] overflow-hidden rounded-[28px] border border-white/12 bg-[#18181c] shadow-2xl shadow-black/40"
    >
      <div className="flex h-12 items-center justify-between border-b border-white/10 px-5">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        </div>
        <span className="text-xs font-medium text-white/75">Guest inquiries</span>
      </div>

      <div className="absolute inset-0">
        {dmBubbles.map((bubble) => (
          <DmBubble key={bubble.text} bubble={bubble} progress={progress} compact={compact} />
        ))}
      </div>
    </motion.div>
  );
}

function ProgressPill({ progress, range }: { progress: MotionValue<number>; range: StoryBeat["range"] }) {
  const opacity = useTransform(progress, range, [0, 1, 0]);
  return <motion.span style={{ opacity }} className="h-1.5 w-8 rounded-full bg-[#f2a96f]" />;
}

function StoryStage({ compact = false }: { compact?: boolean }) {
  const target = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target,
    offset: ["start start", "end end"],
  });
  const progress = useSpring(scrollYProgress, {
    stiffness: compact ? 140 : 180,
    damping: compact ? 34 : 40,
    restDelta: 0.0005,
  });

  return (
    <div ref={target} className={`relative ${compact ? "h-[320svh]" : "h-[305svh]"}`}>
      <div className="sticky top-0 flex h-svh items-center overflow-hidden px-4 py-6 sm:px-6 lg:px-8">
        <div className="relative mx-auto flex w-full max-w-7xl flex-col items-center">
          <BookingFlowStage progress={progress} compact={compact} />
          <StoryCarousel progress={progress} compact={compact} />
          <div className="pointer-events-none absolute bottom-5 left-1/2 z-40 flex -translate-x-1/2 gap-2">
            {storyBeats.map((beat) => (
              <ProgressPill key={beat.title} progress={progress} range={beat.range} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StaticStory() {
  return (
    <div className="bg-[#111114] py-16 md:py-24">
      <div className="mx-auto grid max-w-5xl gap-5 px-4 sm:px-6 lg:px-8">
        {storyBeats.map((beat) => (
          <article key={beat.title} className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 text-center text-white">
            <h3 className="font-serif text-3xl font-semibold leading-tight">{beat.title}</h3>
            {beat.copy ? (
              <p className="mx-auto mt-4 max-w-xl text-white/65">
                {beat.copy}{" "}
                <span className="font-serif text-2xl font-semibold text-[#f2a96f]">{beat.metric}</span>.
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}

export function SpeedToLead() {
  const staticLayout = useMediaQuery("(prefers-reduced-motion: reduce), (max-height: 735px)");
  const desktop = useMediaQuery("(min-width: 1024px)");
  return (
    <section aria-labelledby="messaging-heading" className="bg-[#111114] text-white">
      <h2 id="messaging-heading" className="sr-only">From direct messages to a dinner request</h2>
      <div className="sr-only">
        {storyBeats.map((beat) => (
          <p key={beat.title}>
            {beat.title} {beat.copy ?? ""} {beat.metric ?? ""}
          </p>
        ))}
      </div>
      <div aria-hidden="true">
        {staticLayout ? <StaticStory /> : <StoryStage compact={!desktop} />}
      </div>
    </section>
  );
}
