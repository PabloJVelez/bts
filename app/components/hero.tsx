import { Button } from "~/components/ui/button";
import { WalkthroughButton } from "~/components/walkthrough-button";

export function Hero() {
  return (
    <section className="bg-linear-to-b from-secondary/35 to-background pt-10 pb-10 sm:py-14 lg:py-20">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:px-8">
        <div className="text-center lg:text-left">
          <p className="mb-4 text-xs font-semibold tracking-[0.14em] text-balance text-[#87491f] uppercase">
            Booking &amp; event management for private chefs
          </p>
          <h1 className="mx-auto max-w-xl font-serif text-[clamp(2rem,9.6vw,3rem)] leading-[1.06] font-semibold tracking-tight text-balance lg:mx-0 lg:text-5xl xl:text-6xl">
            Turn dinner inquiries into paid bookings.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-pretty text-[#514d47] sm:text-lg lg:mx-0 xl:text-xl">
            We build your booking system around your menus. Share one link, approve the
            events you want and track deposits, guest details and prep time in one dashboard.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap lg:justify-start">
            <WalkthroughButton />
            <Button asChild variant="outline" className="h-auto min-h-12 whitespace-normal border-foreground/30 px-5 py-3 text-base">
              <a href="#sample">See a sample booking</a>
            </Button>
          </div>
          <p className="mt-4 text-sm text-balance text-[#514d47] sm:text-base">
            Follow a request from the guest’s menu choice to your dashboard.
          </p>
          <div id="regional-ad-notice" />
        </div>

        <img
          src="/images/dinner-service.jpg"
          width={1280}
          height={1792}
          alt="A row of plated starters ready for dinner service"
          className="mx-auto aspect-[2/1] w-full max-w-xl rounded-2xl object-cover object-[50%_70%] shadow-lg shadow-black/5 lg:aspect-[4/3]"
          fetchPriority="high"
        />
      </div>
    </section>
  );
}
