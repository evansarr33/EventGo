import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { eventFormSchema } from "@/lib/validation";

export async function GET(_: Request, { params }: { params: { id: string } }) {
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
    .select("*, event_transports (*), pickup_points (*), event_addons (*)")
    .eq("id", params.id)
    .single();
  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? "Évènement introuvable" }, { status: 404 });
  }
  return NextResponse.json(data);
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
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
    const { error } = await supabase
      .from("events")
      .update({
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
      .eq("id", params.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await replaceChildren(params.id, parsed);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues.map((issue) => issue.message).join(", ") }, { status: 400 });
    }
    console.error(error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const supabaseAuth = createServerSupabaseClient();
  const {
    data: { session }
  } = await supabaseAuth.auth.getSession();
  if (!session) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const supabase = getSupabaseServiceRoleClient();
  const { error } = await supabase.from("events").delete().eq("id", params.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}

async function replaceChildren(eventId: string, payload: z.infer<typeof eventFormSchema>) {
  const supabase = getSupabaseServiceRoleClient();
  await supabase.from("event_transports").delete().eq("event_id", eventId);
  await supabase.from("pickup_points").delete().eq("event_id", eventId);
  await supabase.from("event_addons").delete().eq("event_id", eventId);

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
