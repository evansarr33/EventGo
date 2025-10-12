import { createClient } from "@supabase/supabase-js";
import { getSupabaseServiceRoleClient } from "./supabase-admin";
import type { Database } from "./types.generated";
import type { EventRecord, PreRegistrationRecord } from "./types";

export async function listPublishedEvents() {
  const client = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );

  const { data, error } = await client
    .from("events")
    .select(
      "*, event_transports (*), pickup_points (*), event_addons (*), pre_registrations:pre_registrations (qty, status)"
    )
    .eq("status", "published")
    .order("date", { ascending: true });

  if (error) throw error;

  return data.map((event) => ({
    ...event,
    transports: event.event_transports ?? [],
    pickup_points: event.pickup_points ?? [],
    addons: event.event_addons ?? [],
    pre_registration_progress: event.pre_registrations
      ? event.pre_registrations.reduce((acc, item) =>
          ["pending", "invited_to_pay", "paid"].includes(item.status) ? acc + item.qty : acc,
        0)
      : 0,
    confirmed_seats: event.pre_registrations
      ? event.pre_registrations.reduce((acc, item) => (item.status === "paid" ? acc + item.qty : acc), 0)
      : 0
  })) as EventRecord[];
}

export async function getEventById(eventId: string) {
  const client = getSupabaseServiceRoleClient();
  const { data, error } = await client
    .from("events")
    .select(
      "*, event_transports (*), pickup_points (*), event_addons (*), pre_registrations (*, event:events(*))"
    )
    .eq("id", eventId)
    .single();

  if (error) throw error;

  return {
    ...data,
    transports: data.event_transports ?? [],
    pickup_points: data.pickup_points ?? [],
    addons: data.event_addons ?? [],
    pre_registrations: (data.pre_registrations as PreRegistrationRecord[]) ?? []
  } as EventRecord & { pre_registrations: PreRegistrationRecord[] };
}
