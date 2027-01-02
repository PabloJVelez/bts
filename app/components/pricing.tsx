import { WalkthroughButton } from "~/components/walkthrough-button";

const plans = [
  {
    name: "Yearly",
    price: "$499",
    period: "a year",
    points: [
      "Saves about $100 over 12 monthly payments",
      "Full refund if you cancel within 30 days after launch",
      "Never renews automatically",
    ],
  },
  {
    name: "Monthly",
    price: "$49.99",
    period: "a month",
    points: [
      "Cancel any time by email",
      "Your site stays up through the month you’ve paid for",
      "No further charge after you cancel",
    ],
  },
];

export function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-16 py-16 md:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="pricing-title" className="font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            One service, two ways to pay
          </h2>
          <p className="mt-4 text-lg text-pretty text-[#514d47]">
            No setup fee and no commission on your events.
          </p>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2 md:gap-6">
          {plans.map((plan) => (
            <div key={plan.name} className="rounded-2xl border border-[#e1d7c8] bg-white p-6">
              <h3 className="font-semibold text-[#87491f]">{plan.name}</h3>
              <p className="mt-2">
                <span className="font-serif text-4xl font-semibold">{plan.price}</span>{" "}
                <span className="text-[#514d47]">{plan.period}</span>
              </p>
              <ul className="mt-5 list-disc space-y-2 pl-5 text-[#514d47]">
                {plan.points.map((point) => <li key={point}>{point}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-pretty text-[#514d47]">
          You pay when you accept our written offer. Your paid time starts the day your site
          launches. Cancel before launch for a full refund. Stripe charges its own card
          processing fees. See the <a href="/terms" className="underline underline-offset-4">Terms</a> and{" "}
          <a href="/cancellation-policy" className="underline underline-offset-4">Cancellation &amp; Refund Policy</a>.
        </p>
        <div className="mt-7 text-center"><WalkthroughButton /></div>
      </div>
    </section>
  );
}
