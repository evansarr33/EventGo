import { Suspense } from "react";
import { listPublishedEvents } from "@/lib/events";
import type { EventRecord } from "@/lib/types";
import { EventsExplorer } from "@/components/events-explorer";

async function EventsList() {
  const events = await listPublishedEvents();
  return <EventsContent events={events} />;
}

function EventsContent({ events }: { events: EventRecord[] }) {
  return <EventsExplorer events={events} />;
}

export default function HomePage() {
  return (
    <div>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3">
            <span className="text-sm uppercase tracking-wide text-brand-600">EventGo</span>
            <h1 className="text-3xl font-bold text-slate-900">Le goût du voyage partagé</h1>
            <p className="max-w-2xl text-slate-600">
              Découvrez nos matchs, concerts et city-trips au départ de Bordeaux. Pré-inscrivez-vous, atteignez le seuil
              minimal et finalisez votre paiement seulement quand le départ est confirmé.
            </p>
          </div>
          <div className="max-w-sm rounded-xl bg-brand-50 p-5 text-brand-700 shadow-sm">
            <p className="font-semibold">Comment ça marche ?</p>
            <ol className="mt-3 space-y-1.5 text-sm">
              <li>1. Pré-inscrivez-vous gratuitement.</li>
              <li>2. Recevez un email quand le seuil est atteint.</li>
              <li>3. Payez en toute sécurité via Stripe.</li>
            </ol>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-10 px-6 py-12">
        <Suspense fallback={<p>Chargement des événements...</p>}>
          <EventsList />
        </Suspense>
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-slate-500 lg:flex-row lg:items-center lg:justify-between">
          <p>© {new Date().getFullYear()} EventGo. Tous droits réservés.</p>
          <div className="flex gap-4">
            <a href="#">Mentions légales</a>
            <a href="#">Politique de confidentialité</a>
            <a href="mailto:contact@eventgo.fr">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
