import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { recordsToCsv } from "@/lib/csv";

export async function GET(request: Request) {
  const supabaseAuth = createServerSupabaseClient();
  const {
    data: { session }
  } = await supabaseAuth.auth.getSession();
  if (!session) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const supabase = getSupabaseServiceRoleClient();
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId");

  let query = supabase
    .from("pre_registrations")
    .select("*, event:events (title, date, city)")
    .order("created_at", { ascending: false });
  if (eventId) {
    query = query.eq("event_id", eventId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []).map((row) => ({
    id: row.id,
    event: row.event?.title ?? "",
    date: row.event?.date ?? "",
    city: row.event?.city ?? "",
    email: row.email,
    full_name: row.full_name ?? "",
    plan: row.plan,
    transport: row.transport_key ?? "",
    pickup: row.pickup_key ?? "",
    addons: Array.isArray(row.selected_addons) ? row.selected_addons.join("|") : "",
    qty: row.qty,
    estimated_total: row.estimated_total,
    status: row.status,
    notes: row.notes ?? "",
    created_at: row.created_at
  }));

  if (!rows.length) {
    return NextResponse.json({ error: "Aucune donnée à exporter" }, { status: 404 });
  }

  const csv = recordsToCsv(rows);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pre-registrations-${eventId ?? "all"}.csv"`
    }
  });
}
