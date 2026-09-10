import { useEffect, useState } from "react";
import { StartButton } from "./StartButton";
import { getSegment } from "@/lib/quiz/segments";

/**
 * A quiz CTA that follows the reader down the page. On desktop it appears once
 * the hero button has scrolled away. On mobile it is pinned to the bottom of
 * the viewport immediately so the primary CTA is never below the fold.
 */
export function StickyCta({ segment }: { segment?: string | null }) {
  const [show, setShow] = useState(false);
  const copy = getSegment(segment);

  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 620);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      {/* Mobile: primary CTA always visible at the bottom of the viewport */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:hidden">
        <div className="mx-auto w-full max-w-[560px]">
          <StartButton label={copy.cta} placement="sticky-mobile" />
          <p className="mt-2 text-center text-[11.5px] text-faint">
            {copy.promises.join(" · ")}
          </p>
        </div>
      </div>

      {/* Desktop: scroll-based sticky CTA */}
      <div
        className={`fixed inset-x-0 bottom-0 z-40 hidden border-t border-border/70 bg-background/95 px-5 pb-5 pt-3 backdrop-blur transition-transform duration-300 md:block ${
          show ? "translate-y-0" : "translate-y-full"
        }`}
        aria-hidden={!show}
      >
        <div className="mx-auto w-full max-w-[560px]">
          <StartButton label="Start the 2-minute quiz" placement="sticky" />
          <p className="mt-2 text-center text-[11.5px] text-faint">
            Free to take · no card required
          </p>
        </div>
      </div>
    </>
  );
}
