import { Button } from "~/components/ui/button";
import { openCalendlyPopup, prepareCalendly } from "~/components/calendly-badge";
import { cn } from "~/lib/utils";

type WalkthroughButtonProps = {
  className?: string;
  onOpen?: () => void;
  compact?: boolean;
};

export function WalkthroughButton({ className, onOpen, compact }: WalkthroughButtonProps) {
  return (
    <Button
      type="button"
      aria-haspopup="dialog"
      onPointerEnter={prepareCalendly}
      onFocus={prepareCalendly}
      onPointerDown={prepareCalendly}
      onClick={() => {
        onOpen?.();
        openCalendlyPopup();
      }}
      className={cn(
        "h-auto min-h-12 cursor-pointer whitespace-normal bg-[#944d23] px-5 py-3 text-base font-semibold text-white hover:bg-[#773b1a] focus-visible:ring-[#87491f]",
        compact && "min-h-11 px-4 py-2 text-sm",
        className,
      )}
    >
      <span>Book a <span className={compact ? "sr-only" : undefined}>30-minute </span>walkthrough</span>
    </Button>
  );
}
