import { headers } from "next/headers";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getStripeClient } from "@/lib/stripe";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { sendPaymentConfirmationEmail } from "@/lib/emails";
import type { EventRecord, PreRegistrationRecord } from "@/lib/types";

export async function POST(request: Request) {
  const signature = headers().get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !webhookSecret) {
    return NextResponse.json({ error: "Configuration Stripe incomplète" }, { status: 400 });
  }

  const body = await request.text();
  const stripe = getStripeClient();

  let event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    console.error("Webhook signature verification failed", error);
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const preRegistrationId = session.metadata?.preRegistrationId;
    if (preRegistrationId) {
      const supabase = getSupabaseServiceRoleClient();
      const { data: preRegistration, error } = await supabase
        .from("pre_registrations")
        .select("*, event:events (*)")
        .eq("id", preRegistrationId)
        .single();
      if (!error && preRegistration) {
        await supabase
          .from("pre_registrations")
          .update({ status: "paid", payment_intent_id: session.payment_intent as string })
          .eq("id", preRegistrationId);

        await sendPaymentConfirmationEmail(
          preRegistration as unknown as PreRegistrationRecord,
          (preRegistration.event as unknown as EventRecord) ?? ({} as EventRecord)
        );
      }
    }
  }

  return NextResponse.json({ received: true });
}
