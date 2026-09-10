import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { BOOK_TITLES } from "./types";
import { getAccessPlan } from "./pricing";

type Admin = ReturnType<typeof createClient<Database>>;

async function adminClient(): Promise<Admin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Admin;
}

export type PurchaseInput = {
  email: string;
  planCode: string;
  bookSlug?: string | undefined;
  tradition?: string | undefined;
  voices?: string | undefined;
  showBothSides?: boolean | undefined;
  readerName?: string | undefined;
  origin?: string | undefined;
  providerCustomerId?: string | null | undefined;
  providerSubscriptionId?: string | null | undefined;
  /** Stripe checkout session amount/currency — used only for the Meta CAPI Purchase event. */
  amountCents?: number | undefined;
  currency?: string | undefined;
};

/**
 * Freezes the plan at the moment of payment: creates (or finds) the account,
 * writes ONE user_plans record, and mails the person their sign-in link.
 * Everything after this point reads the record, never the quiz answers.
 */
export async function fulfillPurchase(input: PurchaseInput) {
  const admin = await adminClient();
  const email = input.email.trim().toLowerCase();
  // Deterministic and shared by both fulfilment paths (return screen + webhook),
  // so the browser Pixel and server-side Conversions API always agree on the id
  // for a given subscription and Meta dedupes the two Purchase deliveries.
  const eventId = input.providerSubscriptionId
    ? `purchase-${input.providerSubscriptionId}`
    : `purchase-${email}`;

  // The return screen and the webhook both fulfil; whichever lands first wins.
  if (input.providerSubscriptionId) {
    const { data: already } = await admin
      .from("subscriptions")
      .select("id")
      .eq("provider_subscription_id", input.providerSubscriptionId)
      .maybeSingle();
    if (already) {
      // The webhook got here first (and already sent the Meta CAPI Purchase
      // event below). The buyer is still sitting on the return screen, so
      // mint them a sign-in token instead of dropping them at /auth.
      const origin = input.origin?.startsWith("http") ? input.origin : undefined;
      const link = await admin.auth.admin.generateLink({
        type: "magiclink",
        email,
        ...(origin ? { options: { redirectTo: `${origin}/auth` } } : {}),
      });
      return {
        tokenHash: link.data?.properties?.hashed_token ?? null,
        planId: null,
        bookSlug: input.bookSlug ?? "john",
        eventId,
      };
    }
  }
  const bookSlug = BOOK_TITLES[input.bookSlug ?? ""] ? input.bookSlug! : "john";
  const plan = getAccessPlan(input.planCode);

  let userId: string | null = null;
  const created = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name: input.readerName ?? null },
  });
  if (created.data.user) {
    userId = created.data.user.id;
  } else {
    const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (link.error || !link.data.user) {
      throw new Error(created.error?.message ?? "Could not create the account");
    }
    userId = link.data.user.id;
  }

  // Fulfilment without a provider subscription id (e.g. a stale deployment
  // answering the webhook during a rollout) still dedupes: one fulfilment
  // per user per 15-minute window, so it can't clobber the real record.
  if (!input.providerSubscriptionId) {
    const { data: recent } = await admin
      .from("subscriptions")
      .select("id")
      .eq("user_id", userId)
      .gt("created_at", new Date(Date.now() - 15 * 60 * 1000).toISOString())
      .limit(1);
    if (recent && recent.length > 0) {
      const origin0 = input.origin?.startsWith("http") ? input.origin : undefined;
      const relink0 = await admin.auth.admin.generateLink({
        type: "magiclink",
        email,
        ...(origin0 ? { options: { redirectTo: `${origin0}/auth` } } : {}),
      });
      return {
        tokenHash: relink0.data?.properties?.hashed_token ?? null,
        planId: null,
        bookSlug: input.bookSlug ?? "john",
        eventId,
      };
    }
  }

  await admin.from("user_plans").update({ is_active: false }).eq("user_id", userId);

  const { data: planRow, error: planError } = await admin
    .from("user_plans")
    .insert({
      user_id: userId,
      book_slug: bookSlug,
      book_title: BOOK_TITLES[bookSlug] ?? "John in 30 days",
      // Only public-domain texts, and only ones we actually hold in full.
      translation: input.tradition === "baptist" ? "KJV" : "WEB",
      tradition: input.tradition ?? "unsure",
      voices: input.voices ?? "classic",
      show_both_sides: input.showBothSides ?? true,
      reader_name: input.readerName ?? null,
      is_active: true,
    })
    .select("id")
    .single();
  if (planError || !planRow) {
    // A concurrent fulfilment (return screen vs. webhook) already wrote this
    // user's active plan — treat as fulfilled and just mint the sign-in token.
    if (planError?.code === "23505") {
      const origin2 = input.origin?.startsWith("http") ? input.origin : undefined;
      const relink = await admin.auth.admin.generateLink({
        type: "magiclink",
        email,
        ...(origin2 ? { options: { redirectTo: `${origin2}/auth` } } : {}),
      });
      return {
        tokenHash: relink.data?.properties?.hashed_token ?? null,
        planId: null,
        bookSlug,
        eventId,
      };
    }
    throw new Error(planError?.message ?? "Could not create the plan");
  }

  const periodEnd = new Date(Date.now() + plan.introDays * 86400000).toISOString();
  await admin.from("subscriptions").insert({
    user_id: userId,
    plan_code: plan.code,
    plan_label: plan.label,
    status: "active",
    amount_cents: plan.amountCents,
    current_period_end: periodEnd,
    provider_customer_id: input.providerCustomerId ?? null,
    provider_subscription_id: input.providerSubscriptionId ?? null,
  });

  // Fires exactly once — this branch only runs on the first fulfilment of a
  // given subscription (see the "already" short-circuit above). Never throws,
  // so a Meta-side hiccup can't block account creation.
  if (input.amountCents !== undefined) {
    const { sendMetaPurchaseEvent } = await import("@/lib/meta-capi.server");
    await sendMetaPurchaseEvent({
      eventId,
      eventSourceUrl: `${input.origin?.startsWith("http") ? input.origin : "https://bibleroutine.app"}/checkout-complete`,
      value: input.amountCents / 100,
      currency: (input.currency ?? "usd").toUpperCase(),
      email,
    });
  }

  // Exactly ONE sign-in token per purchase: minting a second one invalidates
  // the first, which is what used to break the emailed link and code.
  const origin = input.origin?.startsWith("http") ? input.origin : undefined;
  const link = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
    ...(origin ? { options: { redirectTo: `${origin}/auth` } } : {}),
  });
  const tokenHash = link.data?.properties?.hashed_token ?? null;
  const actionLink = link.data?.properties?.action_link ?? null;

  // Reminders are on from day one, with a one-click way out in every email.
  const { ensurePreferences, sendWelcome } = await import("@/lib/email/dispatch.server");
  await ensurePreferences(userId, email);
  await sendWelcome(userId, email, bookSlug, origin, actionLink);

  return { tokenHash, planId: planRow.id, bookSlug, eventId };
}
