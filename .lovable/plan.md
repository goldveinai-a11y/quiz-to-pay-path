# Sticky mobile CTA on the landing page

The primary CTA on `/` sits at the bottom of the hero and is often below the fold on narrow phones. Make it a sticky bottom bar on mobile so it is always one tap away.

## What will change

1. **Sticky CTA component** (`src/components/landing/StickyCta.tsx`)
   - Accept the current `segment` so it can render the segment-specific button label and microcopy.
   - Use the existing `useIsMobile` hook.
   - On mobile (`max-width: 768px`): render a fixed bottom bar immediately on page load — no scroll threshold.
   - On desktop: keep the current scroll-based sticky CTA behavior.
   - Bar styling: `fixed inset-x-0 bottom-0`, translucent white background (`bg-background/95`), subtle top border (`border-t border-border/70`), backdrop blur, and `env(safe-area-inset-bottom)` padding.
   - Inside the bar: full-width `StartButton` with the segment label (e.g. "Show me my 7 minutes") and the promise line ("7 minutes, not an hour · Missing a day resets nothing · No card required") in smaller text beneath it.

2. **Hero** (`src/components/landing/Hero.tsx`)
   - Hide the inline CTA button + promise line on mobile so the sticky bar is the only mobile CTA and the hero image stays untouched.
   - Keep the inline CTA visible on desktop.

3. **Landing page** (`src/routes/index.tsx`)
   - Pass `segment` to `<StickyCta />`.
   - Add mobile-only bottom padding to `<main>` so the sticky bar never covers the last section.

## Verification

- Open `/` on a mobile viewport (e.g. iPhone SE / 375×667 and iPhone 14 / 390×844).
- Confirm the CTA is visible before any scroll.
- Confirm the hero image is not resized or moved.
- Scroll to the bottom and confirm the footer is fully visible above the sticky bar.
