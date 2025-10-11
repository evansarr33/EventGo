import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { computePricing, seatsReserved } from "@/lib/pricing";
import { preRegistrationSchema } from "@/lib/validation";
import { sendPreRegistrationReceipt } from "@/lib/emails";

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = preRegistrationSchema.parse({
      ...json,
      qty: Number(json.qty)
    });

    const supabase = getSupabaseServiceRoleClient();

    if (process.env.TURNSTILE_SECRET_KEY) {
      if (!parsed.captchaToken) {
        return NextResponse.json({ error: "Validation anti-robot requise" }, { status: 400 });
      }
      const captchaResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `secret=${process.env.TURNSTILE_SECRET_KEY}&response=${parsed.captchaToken}`
      });
      const captchaResult = await captchaResponse.json();
      if (!captchaResult.success) {
        return NextResponse.json({ error: "La vérification anti-robot a échoué" }, { status: 400 });
      }
    }
    const { data: event, error: eventError } = await supabase
      .from("events")
      .select("*, event_transports (*), event_addons (*), pickup_points (*), pre_registrations (qty, status)")
      .eq("id", parsed.eventId)
      .eq("status", "published")
      .single();

    if (eventError || !event) {
      return NextResponse.json({ error: "Évènement introuvable" }, { status: 404 });
    }

    const eventRecord = {
      ...event,
      transports: event.event_transports ?? [],
      addons: event.event_addons ?? [],
      pickup_points: event.pickup_points ?? []
    };

    const seatsAlreadyReserved = seatsReserved(event.pre_registrations ?? []);
    if (seatsAlreadyReserved + parsed.qty > event.max_seats) {
      return NextResponse.json({ error: "Le quota maximum est dépassé" }, { status: 400 });
    }

    const pricing = computePricing(eventRecord as any, {
      plan: parsed.plan,
      transportKey: parsed.transportKey ?? undefined,
      addonKeys: parsed.addons,
      qty: parsed.qty
    });

    const { data: inserted, error: insertError } = await supabase
      .from("pre_registrations")
      .insert({
        event_id: parsed.eventId,
        email: parsed.email,
        full_name: parsed.fullName,
        plan: parsed.plan,
        transport_key: parsed.transportKey ?? null,
        pickup_key: parsed.pickupKey ?? null,
        qty: parsed.qty,
        selected_addons: parsed.addons,
        estimated_total: pricing.total,
        status: "pending",
        notes: parsed.comment ?? null
      })
      .select("*")
      .single();

    if (insertError || !inserted) {
      return NextResponse.json({ error: insertError?.message ?? "Impossible d'enregistrer" }, { status: 500 });
    }

    await sendPreRegistrationReceipt(inserted as any, eventRecord as any);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues.map((issue) => issue.message).join(", ") }, { status: 400 });
    }
    console.error(error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
