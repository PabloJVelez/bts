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
      "Pricing depends on setup and support. Typically there’s a monthly or yearly maintenance subscription plus a commission on bookings processed through your site. We confirm your setup costs, commission and other fees in writing before paid work starts. Payment processing fees may also apply.",
  },
  {
    question: "Do I still control which events I accept?",
    answer:
      "Yes. Every request lands in your dashboard first. You review it, then accept or decline. Nothing is booked without your approval.",
  },
  {
    question: "Can I collect deposits?",
    answer:
      "Yes. After you accept the event, the client gets a confirmation email with a link to pay the deposit or purchase tickets online.",
  },
  {
    question: "Can clients purchase tickets?",
    answer:
      "Yes. If the event is ticketed, clients can purchase tickets from the same booking flow instead of coordinating payment through DMs.",
  },
  {
    question: "What if I want to keep texting my clients?",
    answer:
      "Keep texting. BTS gives you one place to collect event details, approve the fit, and send the payment link, so DMs stay personal without becoming the place you chase every detail.",
  },
  {
    question: "What if I already have a website?",
    answer:
      "That is common. We handle setup and can work with the domain your clients already know.",
  },
  {
    question: "How long does setup take?",
    answer:
      "You send your menu, photos, and branding. We do the build. Timeline depends on how fast content is ready.",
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
