import Link from "next/link";
import {
  BookOpen,
  ClipboardList,
  Clock,
  FileText,
  ShieldCheck,
  Users2
} from "lucide-react";
import { ReportForm } from "@/components/report-form";

const commitments = [
  {
    title: "Confidentialité garantie",
    description:
      "Les données saisies sont chiffrées et traitées dans un environnement conforme aux exigences de l’administration française.",
    icon: ShieldCheck
  },
  {
    title: "Traçabilité des échanges",
    description:
      "Chaque rapport génère un accusé de réception et un numéro de suivi transmis aux équipes académiques concernées.",
    icon: FileText
  },
  {
    title: "Accompagnement sur-mesure",
    description:
      "Une cellule d’appui nationale reste disponible pour soutenir les médiateurs dans la gestion des situations complexes.",
    icon: Users2
  }
];

const steps = [
  {
    title: "1. Décrire la situation",
    description:
      "Renseignez le contexte de la saisine, les acteurs impliqués et les éléments clés du dossier.",
    icon: ClipboardList
  },
  {
    title: "2. Documenter l’intervention",
    description:
      "Précisez les actions conduites, les échanges réalisés et les préconisations formulées.",
    icon: BookOpen
  },
  {
    title: "3. Planifier le suivi",
    description:
      "Indiquez les suites à donner, les échéances retenues et le niveau de diffusion du rapport.",
    icon: Clock
  }
];

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <div className="bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 overflow-hidden rounded-sm border border-slate-200">
              <span className="flex-1 bg-blue-700" />
              <span className="flex-1 bg-white" />
              <span className="flex-1 bg-red-600" />
            </div>
            <div className="text-xs uppercase tracking-[0.2em] text-slate-600">
              République française
              <div className="text-[10px] font-semibold tracking-[0.32em] text-slate-500">
                Ministère de l’Éducation nationale et de la Jeunesse
              </div>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-6 text-sm text-slate-600">
            <Link href="#mission" className="hover:text-republique-700">
              Mission
            </Link>
            <Link href="#procedure" className="hover:text-republique-700">
              Procédure
            </Link>
            <Link href="#formulaire" className="hover:text-republique-700">
              Saisir un rapport
            </Link>
            <Link
              href="https://www.education.gouv.fr/mediateurs-academiques"
              className="inline-flex items-center rounded-full border border-slate-300 px-4 py-1.5 font-semibold text-slate-700 hover:border-republique-500 hover:text-republique-700"
            >
              Portail national
            </Link>
          </div>
        </div>
      </div>

      <header className="bg-gradient-to-r from-republique-900 via-republique-700 to-republique-600 text-white">
        <div className="main-container space-y-6 py-20">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-white/80">
            Plateforme sécurisée des médiateurs académiques
          </div>
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight md:text-5xl">
            Saisissez vos rapports de médiation et assurez le suivi national des situations sensibles
          </h1>
          <p className="max-w-2xl text-lg text-white/80">
            Cette interface unifiée permet aux médiateurs de l’Éducation nationale de déclarer, documenter et partager leurs interventions en toute sécurité.
            Les informations remontent automatiquement vers les services ministériels concernés.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="#formulaire"
              className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-republique-800 shadow-sm transition hover:bg-slate-100"
            >
              Commencer une saisie
            </Link>
            <Link
              href="https://www.education.gouv.fr/bo/22/Hebdo29/MENE2218072C.htm"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-white/40 px-5 py-3 text-sm font-semibold text-white transition hover:border-white"
            >
              Consulter le cadre réglementaire
            </Link>
          </div>
        </div>
      </header>

      <main className="main-container space-y-20">
        <section id="mission" className="section-card p-10">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-5">
              <h2 className="text-2xl font-semibold text-republique-800">Un outil au service du réseau des médiateurs</h2>
              <p className="text-base text-slate-700">
                La plateforme consolide les signalements traités par les médiateurs académiques et facilite la coordination avec les services nationaux. Elle s’inscrit dans la démarche de simplification des outils numériques du ministère.
              </p>
              <div className="grid gap-6 md:grid-cols-3">
                {commitments.map((commitment) => (
                  <div key={commitment.title} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-republique-100 text-republique-700">
                      <commitment.icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-republique-800">{commitment.title}</h3>
                      <p className="mt-1 text-sm text-slate-600">{commitment.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <aside className="space-y-4 rounded-2xl border border-republique-100 bg-republique-50/80 p-6 text-sm text-republique-900">
              <h3 className="text-lg font-semibold text-republique-800">Référentiel de sécurité</h3>
              <ul className="list-disc space-y-2 pl-5">
                <li>Authentification via l’espace numérique sécurisé du médiateur.</li>
                <li>Journalisation des consultations et des modifications de dossiers.</li>
                <li>Hébergement certifié SecNumCloud et localisation des données en France.</li>
              </ul>
              <p className="text-xs text-republique-900/80">
                Pour toute difficulté d’accès, contactez le support national à l’adresse suivante :
                <br />
                <Link href="mailto:support-mediateurs@education.gouv.fr" className="font-semibold text-republique-700">
                  support-mediateurs@education.gouv.fr
                </Link>
              </p>
            </aside>
          </div>
        </section>

        <section id="procedure" className="grid gap-8 lg:grid-cols-3">
          {steps.map((step) => (
            <div key={step.title} className="section-card flex flex-col gap-4 p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-republique-100 text-republique-700">
                <step.icon className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-republique-800">{step.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{step.description}</p>
              </div>
            </div>
          ))}
        </section>

        <section id="formulaire" className="grid gap-10 lg:grid-cols-[minmax(0,0.6fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <h2 className="text-3xl font-semibold text-republique-800">Déposer un rapport de médiation</h2>
            <p className="text-base text-slate-700">
              Merci de renseigner avec précision les éléments ci-dessous. Le rapport est immédiatement transmis au rectorat et aux services nationaux compétents.
              Les champs marqués d’un astérisque sont obligatoires.
            </p>
            <div className="rounded-xl border border-dashed border-republique-200 bg-republique-50/60 p-4 text-sm text-republique-800">
              <p className="font-semibold">Informations utiles</p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>Un e-mail de confirmation vous sera envoyé avec le numéro de dossier attribué.</li>
                <li>Les pièces volumineuses peuvent être déposées sur le serveur sécurisé Chorus Pro et référencées dans le formulaire.</li>
                <li>Vous pouvez modifier un rapport transmis en contactant le support national.</li>
              </ul>
            </div>
          </div>
          <div className="section-card p-8">
            <ReportForm />
          </div>
        </section>
      </main>

      <footer className="mt-24 border-t border-slate-200 bg-white">
        <div className="main-container flex flex-col gap-4 text-sm text-slate-600 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} Ministère de l’Éducation nationale et de la Jeunesse</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="https://www.education.gouv.fr/accessibilite" className="hover:text-republique-700">
              Accessibilité : partiellement conforme
            </Link>
            <Link href="https://www.education.gouv.fr/mentions-legales" className="hover:text-republique-700">
              Mentions légales
            </Link>
            <Link href="https://www.education.gouv.fr/donnees-personnelles" className="hover:text-republique-700">
              Données personnelles
            </Link>
          </div>
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} EventGo. Tous droits réservés.</p>
        </div>
      </footer>
    </div>
  );
}
