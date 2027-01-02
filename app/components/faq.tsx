"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";

const faqs = [
  {
    question: "What do I need to provide?",
    answer:
      "You provide your menus, photos, pricing, availability and booking rules. We set up the booking experience around your business. You review it before launch.",
  },
  {
    question: "How much does Behind the Sauté cost?",
    answer:
      "$499 for the year, which saves you about $100, or $49.99 a month. There’s no setup fee and we take no commission on your events. You pay when you accept our written offer, but your paid time starts the day your site launches, which is when guests can send requests and pay you online. If you cancel before launch, you get a full refund. On the yearly plan, you can also cancel within 30 days after launch for a full refund, and it never renews automatically. You can cancel the monthly plan any time by email. Your site stays up through the month you’ve paid for, and we won’t charge you again. Stripe charges its own card processing fees.",
  },
  {
    question: "Do I still control which events I accept?",
    answer:
      "Yes. Every request lands in your dashboard first. You review it, then accept or decline. Nothing is booked without your approval.",
  },
  {
    question: "Can I collect deposits?",
    answer:
      "You set your own deposit terms. Every request comes to you first. After you accept it, you arrange payment with your guest, or send a payment link if online payment is enabled for your site.",
  },
  {
    question: "Can clients purchase tickets?",
    answer:
      "Online ticket sales aren’t on by default. If you host ticketed events, ask us on the walkthrough what your site can support.",
  },
  {
    question: "What if I want to keep texting my clients?",
    answer:
      "Keep texting. BTS gives you one place to collect event details, and approve the fit, so DMs stay personal without becoming the place you chase every detail.",
  },
  {
    question: "What if I already have a website?",
    answer:
      "That is common. We handle setup and can work with the domain your clients already know.",
  },
  {
    question: "How long does setup take?",
    answer:
      "You send your menu, photos and branding, and we build the site. Timing depends on how quickly we have everything. You don’t use up any paid time while we build.",
  },
  {
    question: "Do I need a Stripe account?",
    answer:
      "Yes, to take payments online. It’s your own account, and we help you connect it. Stripe will ask you to verify your identity and business and add a bank account. Its review can take time, so it’s best to start early. Guest requests and online payments open together on launch day, once you’ve approved the site and Stripe has approved your account. Your paid time starts then too.",
  },
  {
    question: "Do I need any technical skills?",
    answer:
      "No. We set it up for you. Your day to day is reviewing requests, accepting the right events, and managing upcoming bookings from the admin overview.",
  },
];

export function FAQ() {
  return (
    <section id="faq" className="scroll-mt-16 bg-secondary/30 py-16 md:py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center">
          <h2 className="font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Questions chefs ask
          </h2>
        </div>

      {/* Accordion */}
        <Accordion type="single" collapsible className="mt-12">
          {faqs.map((faq, index) => (
            <AccordionItem
              key={index}
              value={`item-${index}`}
              className="border-border"
            >
              <AccordionTrigger className="text-left font-serif text-base font-semibold text-foreground hover:text-[#87491f] hover:no-underline">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-[#514d47] leading-relaxed">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
