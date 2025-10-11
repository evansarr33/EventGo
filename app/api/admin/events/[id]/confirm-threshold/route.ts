import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { confirmThresholdSchema } from "@/lib/validation";
import { seatsReserved } from "@/lib/pricing";
import { getStripeClient } from "@/lib/stripe";
import { sendPaymentInvitationEmail } from "@/lib/emails";
import type { EventRecord, PreRegistrationRecord } from "@/lib/types";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const supabaseAuth = createServerSupabaseClient();
  const {
    data: { session }
  } = await supabaseAuth.auth.getSession();
  if (!session) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    const payload = confirmThresholdSchema.parse(await request.json().catch(() => ({})));
    const supabase = getSupabaseServiceRoleClient();
    const { data: event, error } = await supabase
      .from("events")
      .select("*, pre_registrations (*), event_transports (*), event_addons (*), pickup_points (*)")
      .eq("id", params.id)
      .single();

    if (error || !event) {
      return NextResponse.json({ error: error?.message ?? "Évènement introuvable" }, { status: 404 });
    }

    const eventRecord = {
      ...event,
      transports: event.event_transports ?? [],
      addons: event.event_addons ?? [],
      pickup_points: event.pickup_points ?? []
    } as unknown as EventRecord;

    const eligible = (event.pre_registrations as PreRegistrationRecord[]).filter((item) =>
      ["pending", "invited_to_pay"].includes(item.status)
    );
    if (!eligible.length) {
      return NextResponse.json({ error: "Aucune pré-inscription éligible" }, { status: 400 });
    }
    const reservedSeats = seatsReserved(eligible);
    if (reservedSeats < event.min_to_confirm) {
      return NextResponse.json({ error: "Le minimum n'est pas encore atteint" }, { status: 400 });
    }
    if (reservedSeats > event.max_seats) {
      return NextResponse.json({ error: "Le quota maximum serait dépassé" }, { status: 400 });
    }

    const stripe = getStripeClient();
    const invitations = [] as Array<{ preRegistration: PreRegistrationRecord; checkoutUrl: string; sessionId: string }>;

    for (const registration of eligible) {
      const sessionStripe = await stripe.checkout.sessions.create({
        mode: "payment",
        success_url: `${process.env.APP_BASE_URL ?? "http://localhost:3000"}/paiement/success?preRegistrationId=${registration.id}`,
        cancel_url: `${process.env.APP_BASE_URL ?? "http://localhost:3000"}/paiement/cancel?preRegistrationId=${registration.id}`,
        customer_email: registration.email,
        metadata: {
          preRegistrationId: registration.id,
          eventId: event.id
        },
        line_items: [
          {
            quantity: registration.qty,
            price_data: {
              currency: "eur",
              unit_amount: Math.round((registration.estimated_total / registration.qty) * 100),
              product_data: {
                name: `${event.title} — ${registration.plan}`
              }
            }
          }
        ]
      });

      if (!sessionStripe.url) {
        return NextResponse.json({ error: "Impossible de générer un lien de paiement" }, { status: 500 });
      }

      invitations.push({
        preRegistration: registration,
        checkoutUrl: sessionStripe.url,
        sessionId: sessionStripe.id
      });
    }

    for (const invitation of invitations) {
      await supabase
        .from("pre_registrations")
        .update({ status: "invited_to_pay", payment_intent_id: invitation.sessionId })
        .eq("id", invitation.preRegistration.id);

      await sendPaymentInvitationEmail(
        {
          checkoutUrl: invitation.checkoutUrl,
          amount: invitation.preRegistration.estimated_total,
          deadline: payload.deadline ?? undefined
        },
        {
          preRegistration: invitation.preRegistration,
          event: eventRecord
        }
      );
    }

    await supabase.from("events").update({ status: "confirmed" }).eq("id", params.id);

    return NextResponse.json({ success: true, invitations: invitations.length });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues.map((issue) => issue.message).join(", ") }, { status: 400 });
    }
    console.error(error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
