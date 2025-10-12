import { notFound } from "next/navigation";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { AdminEventForm } from "@/components/admin-event-form";
import type { EventRecord } from "@/lib/types";

async function fetchEvent(id: string): Promise<EventRecord | null> {
  const supabase = getSupabaseServiceRoleClient();
  const { data, error } = await supabase
    .from("events")
    .select("*, event_transports (*), pickup_points (*), event_addons (*)")
    .eq("id", id)
    .single();
  if (error) {
    console.error(error);
    return null;
  }
  return {
    ...data,
    transports: data.event_transports ?? [],
    pickup_points: data.pickup_points ?? [],
    addons: data.event_addons ?? []
  } as EventRecord;
}

export default async function AdminEventEditPage({ params }: { params: { id: string } }) {
  const event = await fetchEvent(params.id);
  if (!event) {
    notFound();
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Modifier l’évènement</h1>
        <p className="text-sm text-slate-600">Mettez à jour les informations, quotas et options.</p>
      </div>
      <AdminEventForm event={event} />
    </div>
  );
}
