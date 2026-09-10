import { createServerFn } from "@tanstack/react-start";
import type Stripe from "stripe";
import { createStripeClient, getStripeErrorMessage } from "@/lib/stripe.server";
import { resolveStripeEnv } from "./env.server";
import { getAccessPlan } from "@/lib/product/pricing";
import { ensureIntroPrice } from "./catalog.server";
import { ensureRenewalSubscription } from "./subscription.server";

type SessionInput = {
  planCode: string;
  email?: string | undefined;
  bookSlug: string;
  tradition: string;
  readerName?: string | undefined;
  returnUrl: string;
};

type SessionResult = { clientSecret: string } | { error: string };

/**
 * The checkout charges ONLY the intro amount today (mode "payment"), so the
 * form shows a single "Total today" with no auto-rendered renewal line. The
 * card is saved (setup_future_usage) and the renewing subscription is created
 * server-side after the payment clears — see subscription.server.ts.
 */
export const createIntroCheckout = createServerFn({ method: "POST" })
  .inputValidator((data: SessionInput) => {
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))
      throw new Error("Enter a valid email");
    return data;
  })
  .handler(async ({ data }): Promise<SessionResult> => {
    try {
      const environment = resolveStripeEnv();
      const stripe = createStripeClient(environment);
      const plan = getAccessPlan(data.planCode);

      const introPrice = await ensureIntroPrice(stripe, plan.code);

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        ui_mode: "embedded_page",
        // One language everywhere; the auto locale made the pay button overflow.
        locale: "en",
        return_url: data.returnUrl,
        ...(data.email ? { customer_email: data.email } : {}),
        // Needed so we can attach the renewal subscription to a Customer
        // after the payment clears.
        customer_creation: "always",
        line_items: [{ price: introPrice.id, quantity: 1 }],
        payment_intent_data: {
          // Card saved for the renewal billing that starts after the intro period.
          setup_future_usage: "off_session",
          description: `BibleRoutine — ${plan.label}`,
        },
        metadata: {
          planCode: plan.code,
          bookSlug: data.bookSlug,
          tradition: data.tradition,
          readerName: data.readerName ?? "",
        },
        // Stripe takes on tax calculation, collection, filing and remittance.
        managed_payments: { enabled: true },
      } as Stripe.Checkout.SessionCreateParams);

      return { clientSecret: session.client_secret ?? "" };
    } catch (error) {
      return { error: getStripeErrorMessage(error) };
    }
  });

type FinalizeResult =
  | {
      ok: true;
      tokenHash: string | null;
      email: string;
      // Non-identifying purchase facts, used only for analytics on the return screen.
      planCode: string;
      amount: number;
      currency: string;
      // Shared with the server-side Meta Conversions API Purchase call so the
      // browser Pixel fire below dedupes against it instead of double counting.
      metaEventId: string;
    }
  | { ok: false; error: string };

/**
 * Runs right after the card clears: verifies the session server-side, then
 * freezes the plan record and signs the buyer in. The webhook does the same
 * work if the buyer closes the tab first; fulfilment is idempotent.
 */
export const finalizePurchase = createServerFn({ method: "POST" })
  .inputValidator((data: { sessionId: string; origin: string }) => {
    if (!/^cs_[a-zA-Z0-9_]+$/.test(data.sessionId)) throw new Error("Invalid session");
    return data;
  })
  .handler(async ({ data }): Promise<FinalizeResult> => {
    try {
      const environment = resolveStripeEnv();
      const stripe = createStripeClient(environment);
      const session = await stripe.checkout.sessions.retrieve(data.sessionId);
      if (session.payment_status === "unpaid") return { ok: false, error: "Payment not completed" };

      const meta = session.metadata ?? {};
      const email = session.customer_details?.email ?? session.customer_email ?? "";
      if (!email) return { ok: false, error: "No email on the payment" };

      // The renewing subscription is created after the card clears, not at
      // checkout. Idempotent — safe if the webhook already ran.
      const subscriptionId = await ensureRenewalSubscription(stripe, session);

      const { fulfillPurchase } = await import("@/lib/product/purchase.server");
      const result = await fulfillPurchase({
        email,
        planCode: meta["planCode"] ?? "1-month",
        bookSlug: meta["bookSlug"] ?? "john",
        tradition: meta["tradition"] ?? "unsure",
        readerName: meta["readerName"] || undefined,
        origin: data.origin,
        providerCustomerId:
          typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null),
        providerSubscriptionId: subscriptionId,
        amountCents: session.amount_total ?? 0,
        currency: session.currency ?? "usd",
      });
      return {
        ok: true,
        tokenHash: result.tokenHash,
        email,
        planCode: meta["planCode"] ?? "1-month",
        amount: (session.amount_total ?? 0) / 100,
        currency: (session.currency ?? "usd").toUpperCase(),
        metaEventId: result.eventId,
      };
    } catch (error) {
      return { ok: false, error: getStripeErrorMessage(error) };
    }
  });
