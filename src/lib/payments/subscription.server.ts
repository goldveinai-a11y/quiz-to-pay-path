import type Stripe from "stripe";
import { getAccessPlan } from "@/lib/product/pricing";
import { RENEWALS } from "./renewals";
import { ensureRenewalPrice } from "./catalog.server";

/**
 * The checkout itself is a one-time payment (intro amount only — no recurring
 * line item, so Stripe's form shows just "Total today"). The subscription
 * that bills the renewal is created here, after the card clears, using the
 * payment method the buyer saved during checkout.
 *
 * Idempotent: keyed on the checkout session id (metadata lookup + a Stripe
 * idempotency key), so the return screen and the webhook can both call it
 * without ever creating a duplicate subscription.
 */
export async function ensureRenewalSubscription(
  stripe: Stripe,
  session: Stripe.Checkout.Session,
): Promise<string | null> {
  const meta = session.metadata ?? {};
  const plan = getAccessPlan(meta["planCode"]);
  const renewal = RENEWALS[plan.code] ?? RENEWALS["1-month"]!;
  const customerId =
    typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null);
  if (!customerId) return null;

  const existing = await stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 50,
  });
  const match = existing.data.find((s) => s.metadata?.["checkoutSessionId"] === session.id);
  if (match) return match.id;

  // The card was saved with setup_future_usage: "off_session" at checkout.
  const piId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? null);
  let paymentMethodId: string | undefined;
  if (piId) {
    const pi = await stripe.paymentIntents.retrieve(piId);
    const pm =
      typeof pi.payment_method === "string" ? pi.payment_method : (pi.payment_method?.id ?? null);
    if (pm) {
      paymentMethodId = pm;
      await stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: pm },
      });
    }
  }

  // Give the customer their checkout-collected address so renewal invoices
  // can calculate tax.
  const address = session.customer_details?.address;
  if (address) {
    await stripe.customers.update(customerId, {
      address: {
        ...(address.line1 ? { line1: address.line1 } : {}),
        ...(address.line2 ? { line2: address.line2 } : {}),
        ...(address.city ? { city: address.city } : {}),
        ...(address.state ? { state: address.state } : {}),
        ...(address.postal_code ? { postal_code: address.postal_code } : {}),
        ...(address.country ? { country: address.country } : {}),
      },
    });
  }

  const renewalPrice = await ensureRenewalPrice(stripe, renewal);
  const sub = await stripe.subscriptions.create(
    {
      customer: customerId,
      items: [{ price: renewalPrice.id }],
      // Nothing bills until the intro access period ends.
      trial_period_days: plan.introDays,
      ...(paymentMethodId ? { default_payment_method: paymentMethodId } : {}),
      automatic_tax: { enabled: true },
      description: `BibleRoutine — ${plan.label}`,
      metadata: {
        checkoutSessionId: session.id,
        planCode: plan.code,
        bookSlug: meta["bookSlug"] ?? "",
        tradition: meta["tradition"] ?? "",
        readerName: meta["readerName"] ?? "",
      },
    },
    { idempotencyKey: `renewal-${session.id}` },
  );
  return sub.id;
}
