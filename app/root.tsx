import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import type { LinksFunction, MetaFunction } from "react-router";
import "./globals.css";
import { privacyPresentation } from "~/lib/privacy-region.server.js";
import { publicMetaConfig } from "~/lib/meta.server";
import { CalendlyBookingDialog } from "~/components/calendly-badge";

export function loader({ request }: { request: Request }) {
  const config = publicMetaConfig();
  return { ads: config, ...privacyPresentation(request) };
}

export const links: LinksFunction = () => [
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@400;500;600;700&display=swap",
  },
];

export const meta: MetaFunction = () => {
  return [
    { title: "Behind the Sauté | Booking & Event Management for Private Chefs" },
    {
      name: "description",
      content:
        "We build a booking system around your menus. Approve private dinners, collect deposits and manage event details and prep time in one dashboard.",
    },
    { property: "og:title", content: "Behind the Sauté | Booking & Event Management for Private Chefs" },
    {
      property: "og:description",
      content:
        "A booking system built for private chefs. Share your menus, review requests, collect deposits and plan events in one place.",
    },
    { property: "og:url", content: "https://behindthesaute.com" },
    { name: "twitter:card", content: "summary_large_image" },
  ];
};

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <CalendlyBookingDialog />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}
