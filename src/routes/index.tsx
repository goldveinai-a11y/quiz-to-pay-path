import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { segmentFromSearch } from "@/lib/quiz/segments";
import heroArt from "@/assets/art-hero.jpg";
import { Hero } from "@/components/landing/Hero";
import { SocialProof } from "@/components/landing/SocialProof";
import { FeatureRow } from "@/components/landing/FeatureRow";
import { Reviews } from "@/components/landing/Reviews";
import { Faq } from "@/components/landing/Faq";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { StartButton } from "@/components/landing/StartButton";
import { StickyCta } from "@/components/landing/StickyCta";
import { ArtBlock } from "@/components/art/ArtBlock";
import { LiveSessionLoop } from "@/components/product/LiveSessionLoop";
import { useReturningReader } from "@/lib/auth/useReturningReader";

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "preload", as: "image", href: heroArt, fetchpriority: "high" }],
    meta: [
      { title: "BibleRoutine — understand the Bible in 7 minutes a day" },
      {
        name: "description",
        content:
          "Take the 2-minute quiz and get a 30-day Bible reading plan matched to your tradition, your pace and what you're going through.",
      },
      { property: "og:title", content: "BibleRoutine — understand the Bible in 7 minutes a day" },
      {
        property: "og:description",
        content: "A 30-day Bible plan built around your tradition, your pace and your questions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  useReturningReader();
  const router = useRouter();
  // The segment lives in the query string, which SSR/prerender does not know.
  // Rendering the neutral copy first and swapping after hydration keeps the
  // markup stable; the swap is a single paint on tagged traffic.
  const [segment, setSegment] = useState<string | null>(null);
  useEffect(() => {
    setSegment(segmentFromSearch(window.location.search));
    router.preloadRoute({ to: "/quiz" }).catch(() => {});
  }, [router]);
  return (
    <main className="min-h-screen bg-background pb-32 md:pb-24">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-[560px] items-center justify-center px-5">
          <span className="font-serif text-[20px] tracking-tight text-ink">BibleRoutine</span>
        </div>
      </header>

      <Hero segment={segment} />
      <SocialProof />

      <section className="bg-parchment py-14">
        <div className="mx-auto w-full max-w-[560px] px-5">
          <h2 className="text-center text-[26px] leading-tight text-ink">Why people choose BibleRoutine</h2>
          <p className="mx-auto mb-10 mt-2 max-w-[400px] text-center text-[14px] text-muted-foreground">
            Short daily readings, real explanation, no theology degree required
          </p>

          <FeatureRow
            title="Seven minutes, every morning"
            text="One passage a day, sized to the time you actually have. Missing a day resets nothing — that is the point."
          >
            <div className="flex h-full flex-col bg-card">
              <ArtBlock tone="teal" height={168} eyebrow="Day 4" />
              <div className="flex flex-1 flex-col p-4">
                <p className="font-serif text-[17px] leading-snug text-ink">Psalm 23</p>
                <p className="mt-1 text-[12px] text-muted-foreground">6 min · shepherd imagery</p>
                <div className="mt-5 space-y-2.5">
                  {["Read", "Explain", "Reflect", "Note it down"].map((s) => (
                    <div key={s} className="rounded-lg bg-secondary px-3 py-2.5 text-[12px] text-ink2">
                      {s}
                    </div>
                  ))}
                </div>
                <span className="mt-auto block h-[34px] rounded-xl bg-ink" />
              </div>
            </div>
          </FeatureRow>

          <FeatureRow
            title="The word behind the word"
            text="Hebrew and Greek made readable — what the word meant, how often it appears, why it matters here."
          >
            <LiveSessionLoop book="John" />
          </FeatureRow>

          <FeatureRow
            title="Context that stays with you"
            text="Who wrote it, to whom, and what came before — so the next chapter isn't a cold start."
          >
            <div className="flex h-full flex-col bg-card">
              <ArtBlock tone="terra" height={158} eyebrow="Context" />
              <div className="flex flex-1 flex-col p-4">
                <p className="font-serif text-[17px] text-ink">Letter to Rome, ~57 AD</p>
                <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
                  Paul writes to a church he has never visited, arguing that grace reaches Jew and
                  Gentile on the same terms.
                </p>
                <div className="mt-4 space-y-2">
                  {["Who wrote it", "Who heard it first", "What came before"].map((s) => (
                    <div key={s} className="rounded-lg bg-secondary px-3 py-2 text-[11.5px] text-ink2">
                      {s}
                    </div>
                  ))}
                </div>
                <div className="mt-auto pt-4">
                  <div className="h-1.5 w-full rounded-full bg-secondary">
                    <div className="h-1.5 w-2/3 rounded-full bg-teal" />
                  </div>
                  <p className="mt-2 font-mono text-[10px] text-faint">CHAPTER 9 OF 16</p>
                </div>
              </div>
            </div>
          </FeatureRow>
        </div>
      </section>

      <Reviews />
      <Faq />

      <section className="mx-auto w-full max-w-[560px] px-5 py-14 text-center">
        <h2 className="text-[28px] leading-tight text-ink">Start today</h2>
        <p className="mx-auto mt-2 max-w-[380px] text-[14px] text-muted-foreground">
          Answer 2 minutes of questions and get your 30-day plan.
        </p>
        <div className="mt-6">
          <StartButton label="Start the quiz" placement="footer" />
        </div>
      </section>

      <SiteFooter />
      <StickyCta segment={segment} />
    </main>
  );
}
