import Link from "next/link";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { formatDate } from "@/lib/utils";
import { seatsConfirmed, seatsReserved } from "@/lib/pricing";
import type { EventRecord } from "@/lib/types";
import { Button } from "@/components/ui/button";

async function fetchEvents(): Promise<EventRecord[]> {
  const supabase = getSupabaseServiceRoleClient();
  const { data, error } = await supabase
    .from("events")
    .select(
      "*, event_transports (*), pickup_points (*), event_addons (*), pre_registrations (qty, status, estimated_total)"
    )
    .order("date", { ascending: true });
  if (error) throw error;
  return data.map((event) => ({
    ...event,
    transports: event.event_transports ?? [],
    pickup_points: event.pickup_points ?? [],
    addons: event.event_addons ?? [],
    pre_registration_progress: seatsReserved(event.pre_registrations ?? []),
    confirmed_seats: seatsConfirmed(event.pre_registrations ?? [])
  })) as EventRecord[];
}

export default async function AdminDashboardPage() {
  const events = await fetchEvents();
  const totalPreRegistrations = events.reduce((acc, event) => acc + (event.pre_registration_progress ?? 0), 0);
  const totalConfirmed = events.reduce((acc, event) => acc + (event.confirmed_seats ?? 0), 0);

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-600">
          Suivez vos événements, pré-inscriptions et actions clés depuis un seul endroit.
        </p>
      </section>

      <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Pré-inscriptions" value={totalPreRegistrations.toString()} />
        <KpiCard label="Participants confirmés" value={totalConfirmed.toString()} />
        <KpiCard label="Événements publiés" value={events.filter((e) => e.status === "published").length.toString()} />
        <KpiCard label="Événements confirmés" value={events.filter((e) => e.status === "confirmed").length.toString()} />
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Événements</h2>
          <Link href="/admin/events/new" className="text-sm text-brand-600 hover:text-brand-700">
            + Nouveau
          </Link>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Titre</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Min/Max</th>
                <th className="px-4 py-3 text-left">Pré-inscrits</th>
                <th className="px-4 py-3 text-left">Statut</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
              {events.map((event) => (
                <tr key={event.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{event.title}</div>
                    <div className="text-xs text-slate-500">{event.city}</div>
                  </td>
                  <td className="px-4 py-3">{formatDate(event.date)}</td>
                  <td className="px-4 py-3">
                    {event.min_to_confirm} / {event.max_seats}
                  </td>
                  <td className="px-4 py-3">
                    {event.pre_registration_progress ?? 0} pré-inscrits
                    <div className="text-xs text-slate-500">
                      {event.confirmed_seats ?? 0} confirmés
                    </div>
                  </td>
                  <td className="px-4 py-3 capitalize">{event.status}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/admin/events/${event.id}`}
                        className="rounded border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-brand-300"
                      >
                        Éditer
                      </Link>
                      <form action={`/api/admin/events/${event.id}/confirm-threshold`} method="post">
                        <Button type="submit" className="bg-emerald-600 px-3 py-1 text-xs" disabled={event.status === "confirmed"}>
                          Confirmer seuil
                        </Button>
                      </form>
                      <Link
                        href={`/api/admin/export?eventId=${event.id}`}
                        className="rounded border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-brand-300"
                      >
                        Export CSV
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}
