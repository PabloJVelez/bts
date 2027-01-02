import { WalkthroughButton } from "~/components/walkthrough-button";

export function FinalCTA() {
  return (
    <section className="bg-linear-to-b from-secondary to-background px-4 py-16 text-center md:py-24">
      <h2 className="mx-auto max-w-2xl font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        What would this look like for your menus?
      </h2>
      <p className="mx-auto mt-5 max-w-xl text-lg text-pretty text-[#514d47]">
        In 30 minutes, we’ll walk through a guest request, your approval and how
        payment works. Then we’ll cover setup and pricing for your business.
      </p>
      <WalkthroughButton className="mt-7" />
      <p className="mt-5 text-sm text-[#514d47]">
        Prefer email?{" "}
        <a href="mailto:pmltechpile@gmail.com?subject=BTS%20walkthrough" className="font-medium underline underline-offset-4">
          Ask about a walkthrough
        </a>
      </p>
    </section>
  );
}
