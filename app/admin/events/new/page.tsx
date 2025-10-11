import { AdminEventForm } from "@/components/admin-event-form";

export default function AdminEventCreatePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Nouvel évènement</h1>
        <p className="text-sm text-slate-600">Complétez les informations pour publier votre prochain départ.</p>
      </div>
      <AdminEventForm />
    </div>
  );
}
