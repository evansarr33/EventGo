import Link from "next/link";
import { getSupabaseServiceRoleClient } from "@/lib/supabase-admin";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { PreRegistrationRecord } from "@/lib/types";

async function fetchPreRegistrations(): Promise<PreRegistrationRecord[]> {
  const supabase = getSupabaseServiceRoleClient();
  const { data, error } = await supabase
    .from("pre_registrations")
    .select("*, event:events (title, date, city)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((item) => ({
    ...item,
    selected_addons: (item.selected_addons as string[]) ?? [],
    event: item.event ?? undefined,
    notes: item.notes ?? null
  })) as PreRegistrationRecord[];
}

export default async function AdminPreRegistrationsPage() {
  const preRegistrations = await fetchPreRegistrations();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Pré-inscriptions</h1>
        <p className="text-sm text-slate-600">
          Visualisez les demandes, envoyez les liens de paiement et exportez vos données.
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Participant</th>
              <th className="px-4 py-3 text-left">Évènement</th>
              <th className="px-4 py-3 text-left">Plan</th>
              <th className="px-4 py-3 text-left">Quantité</th>
              <th className="px-4 py-3 text-left">Total estimé</th>
              <th className="px-4 py-3 text-left">Statut</th>
              <th className="px-4 py-3 text-left">Notes</th>
              <th className="px-4 py-3 text-left">Créé le</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
            {preRegistrations.map((registration) => (
              <tr key={registration.id}>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{registration.full_name ?? registration.email}</div>
                  <div className="text-xs text-slate-500">{registration.email}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{registration.event?.title}</div>
                  <div className="text-xs text-slate-500">{registration.event ? formatDate(registration.event.date) : ""}</div>
                </td>
                <td className="px-4 py-3 capitalize">{registration.plan}</td>
                <td className="px-4 py-3">{registration.qty}</td>
                <td className="px-4 py-3">{formatCurrency(registration.estimated_total)}</td>
                <td className="px-4 py-3 capitalize">{registration.status.replace(/_/g, " ")}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{registration.notes ?? "—"}</td>
                <td className="px-4 py-3">{formatDate(registration.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-3">
        <Link
          href="/api/admin/export"
          className="rounded border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:border-brand-300"
        >
          Export global CSV
        </Link>
      </div>
    </div>
  );
}
