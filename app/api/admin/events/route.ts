import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { eventFormSchema } from "@/lib/validation";
import { z } from "zod";

export async function GET() {
  const supabaseAuth = createServerSupabaseClient();
  const {
    data: { session }
  } = await supabaseAuth.auth.getSession();
  if (!session) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const supabase = getSupabaseServiceRoleClient();
  const { data, error } = await supabase
    .from("events")
    .select("*, event_transports (*), event_addons (*), pickup_points (*)")
    .order("created_at", { ascending: false });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const supabaseAuth = createServerSupabaseClient();
  const {
    data: { session }
  } = await supabaseAuth.auth.getSession();
  if (!session) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = eventFormSchema.parse({
      ...body,
      minToConfirm: Number(body.minToConfirm),
      maxSeats: Number(body.maxSeats),
      basePrice: Number(body.basePrice)
    });

    const supabase = getSupabaseServiceRoleClient();
    const { data: event, error } = await supabase
      .from("events")
      .insert({
        title: parsed.title,
        city: parsed.city,
        date: parsed.date,
        category: parsed.category,
        image_url: parsed.imageUrl,
        description: parsed.description,
        min_to_confirm: parsed.minToConfirm,
        max_seats: parsed.maxSeats,
        base_price: parsed.basePrice,
        status: parsed.status
      })
      .select("*")
      .single();

    if (error || !event) {
      return NextResponse.json({ error: error?.message ?? "Impossible de créer l'évènement" }, { status: 500 });
    }

    await syncChildren(event.id, parsed);

    return NextResponse.json({ id: event.id });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues.map((issue) => issue.message).join(", ") }, { status: 400 });
    }
    console.error(error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}

async function syncChildren(
  eventId: string,
  payload: z.infer<typeof eventFormSchema>
) {
  const supabase = getSupabaseServiceRoleClient();

  if (payload.transports.length) {
    await supabase.from("event_transports").insert(
      payload.transports.map((transport) => ({
        event_id: eventId,
        key: transport.key,
        label: transport.label,
        price: transport.price
      }))
    );
  }

  if (payload.pickupPoints.length) {
    await supabase.from("pickup_points").insert(
      payload.pickupPoints.map((pickup) => ({
        event_id: eventId,
        key: pickup.key,
        label: pickup.label
      }))
    );
  }

  if (payload.addons.length) {
    await supabase.from("event_addons").insert(
      payload.addons.map((addon) => ({
        event_id: eventId,
        key: addon.key,
        label: addon.label,
        price: addon.price
      }))
    );
  }
}
