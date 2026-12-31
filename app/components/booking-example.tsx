import { CheckCircle2, CalendarDays, ReceiptText } from "lucide-react";
import { WalkthroughButton } from "~/components/walkthrough-button";

// An illustration from the dinner-for-eight reel, never a live quote or a BTS fee.
const guests = 8;
const ticketPrice = 95;
const depositTickets = 4;
const total = guests * ticketPrice;
const deposit = depositTickets * ticketPrice;
const week = ["28", "29", "30", "31", "1", "2", "3"];

export function ChefCalendarExample() {
  return (
    <div className="@container rounded-2xl bg-[#143c32] text-[#fffaf1]">
      <div className="p-4 @sm:p-6">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="flex items-center gap-2 font-semibold">
            <CalendarDays aria-hidden size={17} /> Chef calendar
          </span>
          <span className="text-[#f8d298]">December</span>
        </div>
        <div aria-hidden="true" className="my-4 grid grid-cols-7 border-y border-white/20 py-3 text-center text-xs tabular-nums">
          {week.map((day, index) => (
            <div key={day} className="flex flex-col items-center gap-1">
              <span className="text-white/80">{'MTWTFSS'[index]}</span>
              <span className={day === "29" ? "grid size-6 place-items-center rounded-full bg-[#f8d298] font-bold text-[#143c32]" : "leading-6"}>
                {day}
              </span>
            </div>
          ))}
        </div>
        <p className="text-sm font-medium text-[#f8d298]">Tue, Dec 29 · 5:00 PM</p>
        <p className="mt-1 font-serif text-xl leading-snug font-semibold @sm:text-2xl">Coastal Italian · {guests} guests</p>
        <p className="mt-2 text-sm text-white/85">Prep and travel time reserved</p>
        <p className="mt-4 flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 aria-hidden size={17} className="shrink-0 text-[#f8d298]" />
          ${deposit} deposit received
        </p>
      </div>
    </div>
  );
}

export function BookingExample() {
  return (
    <section id="sample" aria-labelledby="sample-title" tabIndex={-1} className="scroll-mt-16 border-y bg-secondary/70 py-10 sm:py-14">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-[0.15em] text-[#87491f] uppercase">Sample booking</p>
          <h2 id="sample-title" className="mt-2 font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            “How much for eight?”
          </h2>
          <p className="mt-3 text-pretty text-[#514d47]">
            Olivia requests your Coastal Italian menu for eight. You review the details and
            approve the dinner. Only then does she get a payment link.
          </p>
        </div>
        <div className="mx-auto mt-6 grid max-w-lg gap-4 md:max-w-none md:grid-cols-2 md:gap-6">
          <div className="flex flex-col justify-between rounded-2xl border border-[#e1d7c8] bg-white p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#87491f]">
              <ReceiptText aria-hidden size={18} /> Guest estimate
            </h3>
            <dl className="my-4 divide-y border-y text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt>Dinner for {guests}<span className="block text-[#5d5851]">{guests} guests × ${ticketPrice}</span></dt>
                <dd className="font-serif text-2xl font-semibold">${total}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt>Deposit<span className="block text-[#5d5851]">{depositTickets} tickets × ${ticketPrice}</span></dt>
                <dd className="font-serif text-2xl font-semibold text-[#87491f]">${deposit}</dd>
              </div>
            </dl>
            <p className="text-sm leading-relaxed text-[#514d47]">
              Olivia pays for {depositTickets} tickets to cover the deposit. That leaves ${total - deposit} to pay.
            </p>
          </div>
          <ChefCalendarExample />
        </div>
        <p className="mt-5 text-center text-sm text-balance text-[#5d5851]">
          Example dinner prices, not BTS fees. You set the menu prices and deposit terms.
        </p>
        <WalkthroughButton className="mt-5 w-full md:hidden" />
      </div>
    </section>
  );
}
