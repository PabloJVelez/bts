"use client";

import { useRef, useState } from "react";
import { useLocation } from "react-router";
import { Menu, X } from "lucide-react";
import { WalkthroughButton } from "~/components/walkthrough-button";

const navLinks = [
  { href: "#sample", label: "Sample booking" },
  { href: "#story", label: "How it works" },
  { href: "#faq", label: "FAQ" },
];

export function Header() {
  const [isOpen, setIsOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const home = useLocation().pathname === "/" ? "" : "/";
  function closeMenu() {
    setIsOpen(false);
    menu.current?.focus();
  }

  return (
    <header
      className="sticky top-0 z-[70] w-full border-b border-border bg-background/95 backdrop-blur"
      onKeyDown={(e) => {
        if (isOpen && e.key === "Escape") closeMenu();
      }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <a href={home || "#"} onClick={() => setIsOpen(false)} className="font-serif text-xl font-semibold tracking-tight">
          Behind the <span className="text-[#944d23]">Sauté</span>
        </a>
        <nav aria-label="Main" className="hidden items-center gap-5 md:flex lg:gap-8">
          {navLinks.map((link) => (
            <a key={link.href} href={home + link.href} className="py-3 text-sm font-medium text-[#514d47] hover:underline">
              {link.label}
            </a>
          ))}
        </nav>
        <WalkthroughButton compact className="hidden md:inline-flex" />
        <button
          ref={menu}
          type="button"
          className="grid size-11 place-items-center rounded-md md:hidden"
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Toggle menu"
          aria-expanded={isOpen}
          aria-controls="mobile-navigation"
        >
          {isOpen ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>
      <nav
        id="mobile-navigation"
        aria-label="Mobile"
        hidden={!isOpen}
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-4.1rem)] overflow-y-auto border-y bg-background px-4 py-4 shadow-md md:hidden"
      >
        {navLinks.map((link) => (
          <a key={link.href} href={home + link.href} onClick={() => setIsOpen(false)} className="block py-3 text-base font-medium">
            {link.label}
          </a>
        ))}
        <WalkthroughButton onOpen={closeMenu} className="mt-3 w-full" />
      </nav>
    </header>
  );
}
