import Link from "next/link";
import { Suspense, type ElementType } from "react";
import {
  ArrowRight,
  CalendarDays,
  Globe2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  Users
} from "lucide-react";
import { listPublishedEvents } from "@/lib/events";
import type { EventRecord } from "@/lib/types";
import { EventsExplorer } from "@/components/events-explorer";
import { SiteNavigation } from "@/components/site-navigation";

type IconComponent = ElementType;

const navLinks = [
  { label: "Événements", href: "#evenements" },
  { label: "Fonctionnement", href: "#fonctionnement" },
  { label: "Avantages", href: "#avantages" },
  { label: "Communauté", href: "#temoignages" },
  { label: "FAQ", href: "#faq" }
];

const highlightStats = [
  {
    label: "Places confirmées",
    value: "1 200+",
    description: "Voyageurs bordelais partis grâce à EventGo cette année."
  },
  {
    label: "Taux de confirmation",
    value: "92%",
    description: "Des départs atteignent le minimum requis en moins de 10 jours."
  },
  {
    label: "Économies réalisées",
    value: "jusqu’à -35%",
    description: "Sur les billets d’entrée et les transports groupés."
  }
];

const steps: Array<{ title: string; description: string; detail: string; icon: IconComponent }> = [
  {
    title: "Choisissez votre événement",
    description: "Explorez concerts, matchs, city-trips et expériences culturelles au départ de Bordeaux.",
    detail: "Calendrier mis à jour chaque semaine avec les nouvelles sorties.",
    icon: CalendarDays
  },
  {
    title: "Pré-inscrivez-vous",
    description: "Bloquez votre place gratuitement en quelques clics, sans paiement immédiat.",
    detail: "Votre carte n’est débitée que lorsque le seuil de participants est atteint.",
    icon: Users
  },
  {
    title: "Atteignez le seuil",
    description: "Suivez en direct la jauge communautaire et invitez vos amis pour déclencher le départ.",
    detail: "Notifications e-mail et SMS dès que l’objectif est franchi.",
    icon: Sparkles
  },
  {
    title: "Voyagez ensemble",
    description: "Transport, billets et options premium sont gérés par nos équipes sur place.",
    detail: "Accompagnateurs EventGo dédiés pour chaque expérience confirmée.",
    icon: MapPin
  }
];

const features: Array<{ title: string; description: string; badge: string; icon: IconComponent }> = [
  {
    title: "Tarifs de groupe garantis",
    description: "Nous négocions en amont avec nos partenaires pour sécuriser les meilleures conditions tarifaires.",
    badge: "Économies immédiates",
    icon: Ticket
  },
  {
    title: "Organisation clé en main",
    description: "Une équipe opérationnelle dédiée coordonne transport, billets, assurances et options sur-mesure.",
    badge: "Tranquillité d’esprit",
    icon: ShieldCheck
  },
  {
    title: "Communauté locale active",
    description: "Plus de 8 000 membres bordelais recommandent des sorties et votent pour les prochaines destinations.",
    badge: "Club Bordeaux",
    icon: Users
  },
  {
    title: "Suivi temps réel",
    description: "Tableau de bord personnel, paiements sécurisés par Stripe et rappel automatique des échéances.",
    badge: "Espace membre",
    icon: Sparkles
  }
];

const testimonials = [
  {
    quote:
      "EventGo a confirmé notre déplacement à Barcelone en 8 jours. Toute la logistique était réglée et nous avons économisé plus de 150 € par personne.",
    author: "Claire D.",
    role: "Capitaine des Girondins Club",
    highlight: "Groupe de 48 voyageurs",
    initials: "CD"
  },
  {
    quote:
      "En tant que CE, nous avons enfin trouvé un partenaire réactif pour organiser des sorties collectives. Les reporting et les relances automatiques sont précieux.",
    author: "Mathieu L.",
    role: "Responsable CSE TechRiver",
    highlight: "6 événements validés",
    initials: "ML"
  }
];

const faqs = [
  {
    question: "Dois-je payer lors de la pré-inscription ?",
    answer:
      "Non. La pré-inscription bloque votre place gratuitement. Nous vous envoyons un lien de paiement uniquement quand le seuil minimal de participants est atteint."
  },
  {
    question: "Que se passe-t-il si le minimum n’est pas atteint ?",
    answer:
      "Nous vous proposons une nouvelle date ou une alternative similaire. Vous pouvez également annuler sans frais depuis votre espace membre."
  },
  {
    question: "Comment fonctionnent les tarifs réduits ?",
    answer:
      "EventGo regroupe les participants pour bénéficier de tarifs de groupe négociés auprès des transporteurs et organisateurs. Plus la communauté est mobilisée, plus la réduction est importante."
  },
  {
    question: "Proposez-vous des offres sur-mesure ?",
    answer:
      "Oui, notre équipe B2B accompagne les entreprises, CSE et associations pour monter des opérations privatisées avec accompagnement personnalisé."
  }
];

const previewEvents = [
  {
    title: "Match Ligue 1 — OM vs Bordeaux",
    date: "14 septembre",
    status: "84% du seuil atteint",
    detail: "Bus + tribune latérale",
    accent: "Sport"
  },
  {
    title: "Concert Coldplay — Paris La Défense",
    date: "28 juin",
    status: "Nouveau",
    detail: "TGV direct + Catégorie Or",
    accent: "Concert"
  },
  {
    title: "City-trip Barcelone",
    date: "Pont de novembre",
    status: "Liste d’attente",
    detail: "Vol + hôtel 4★ + match Barça",
    accent: "City-trip"
  }
];

async function EventsList() {
  const events = await listPublishedEvents();
  return <EventsContent events={events} />;
}

function EventsContent({ events }: { events: EventRecord[] }) {
  return <EventsExplorer events={events} />;
}

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-hidden bg-slate-50">
      <div className="relative isolate overflow-hidden bg-slate-950 text-white">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-32 left-1/2 h-96 w-[110%] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_center,_rgba(76,145,255,0.45),_rgba(12,16,36,0))]" />
          <div className="absolute bottom-[-12rem] right-[-8rem] h-80 w-80 rounded-full bg-[radial-gradient(circle_at_center,_rgba(12,91,230,0.6),_transparent_70%)] blur-3xl" />
        </div>
        <SiteNavigation navLinks={navLinks} />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-12 lg:grid-cols-[1.05fr,0.95fr] lg:pb-28 lg:pt-16">
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm text-white/80">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Tarifs de groupe garantis dès que la communauté confirme
            </div>
            <div className="space-y-4">
              <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
                Les sorties bordelaises qui se confirment ensemble
              </h1>
              <p className="max-w-xl text-lg text-white/80">
                EventGo fédère les supporters, mélomanes et curieux de la région pour profiter d’événements inoubliables aux meilleurs tarifs. Pré-inscrivez-vous, partagez et embarquez dès que le seuil est franchi.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="#evenements"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-base font-semibold text-slate-900 shadow-lg transition hover:bg-slate-100"
              >
                Explorer les départs
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="#fonctionnement"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/30 px-6 py-3 text-base font-semibold text-white/80 transition hover:border-white hover:text-white"
              >
                Comment ça marche ?
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {previewEvents.map((item) => (
                <div
                  key={item.title}
                  className="flex flex-col gap-2 rounded-2xl border border-white/15 bg-white/5 p-4 shadow-lg shadow-slate-900/20"
                >
                  <div className="flex items-center justify-between text-sm text-white/70">
                    <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium uppercase tracking-wide text-white">
                      {item.accent}
                    </span>
                    <span>{item.date}</span>
                  </div>
                  <p className="text-base font-semibold text-white">{item.title}</p>
                  <p className="text-sm text-white/70">{item.detail}</p>
                  <span className="text-sm font-medium text-brand-200">{item.status}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="relative">
            <div className="absolute -top-10 -left-12 hidden h-24 w-24 rounded-full bg-[radial-gradient(circle_at_center,_rgba(255,255,255,0.15),_transparent_70%)] blur-xl lg:block" />
            <div className="relative rounded-3xl border border-white/15 bg-white/5 p-6 shadow-[0_24px_120px_rgba(7,19,54,0.45)] backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                  <Globe2 className="h-6 w-6 text-brand-200" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm uppercase tracking-widest text-white/60">Le hub EventGo</p>
                  <p className="text-lg font-semibold">Votre expérience tout-en-un</p>
                </div>
              </div>
              <ul className="mt-6 space-y-4 text-sm text-white/70">
                <li className="flex items-start gap-3">
                  <Star className="mt-0.5 h-4 w-4 text-brand-200" aria-hidden="true" />
                  <span>Suivez en direct la jauge de participants pour chaque départ.</span>
                </li>
                <li className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 text-brand-200" aria-hidden="true" />
                  <span>Paiements sécurisés, assurances et accompagnement sur place inclus.</span>
                </li>
                <li className="flex items-start gap-3">
                  <Users className="mt-0.5 h-4 w-4 text-brand-200" aria-hidden="true" />
                  <span>Groupes privés pour voyager entre collègues ou amis.</span>
                </li>
              </ul>
              <div className="mt-6 rounded-2xl bg-white/8 p-4 text-sm text-white/80">
                <p className="font-semibold text-white">Depuis Bordeaux</p>
                <p>Départs en bus, train, avion et navettes privées vers les plus grands événements européens.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      <section className="relative -mt-12 pb-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid gap-6 md:grid-cols-3">
            {highlightStats.map((stat) => (
              <div key={stat.label} className="rounded-3xl border border-white/80 bg-white p-6 shadow-xl shadow-slate-900/5">
                <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">{stat.label}</p>
                <p className="mt-3 text-3xl font-bold text-slate-900">{stat.value}</p>
                <p className="mt-2 text-sm text-slate-600">{stat.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <main className="space-y-24 pb-24">
        <section id="fonctionnement" className="mx-auto max-w-6xl px-6">
          <div className="mb-10 flex flex-col gap-4 text-center">
            <span className="text-sm font-semibold uppercase tracking-[0.3em] text-brand-600">Fonctionnement</span>
            <h2 className="text-3xl font-bold text-slate-900 sm:text-4xl">Quatre étapes pour valider votre sortie</h2>
            <p className="mx-auto max-w-2xl text-base text-slate-600">
              Nous simplifions l’inscription, la confirmation et la logistique pour que vous puissiez vous concentrer sur l’expérience.
            </p>
          </div>
          <div className="grid gap-6 lg:grid-cols-4">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <div key={step.title} className="relative flex h-full flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="text-sm font-semibold uppercase tracking-[0.25em] text-slate-400">Étape {index + 1}</div>
                  <h3 className="text-lg font-semibold text-slate-900">{step.title}</h3>
                  <p className="text-sm text-slate-600">{step.description}</p>
                  <p className="text-sm font-medium text-slate-500">{step.detail}</p>
                </div>
              );
            })}
          </div>
        </section>
        <section id="avantages" className="bg-white py-16">
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-10 flex flex-col gap-4 text-center">
              <span className="text-sm font-semibold uppercase tracking-[0.3em] text-brand-600">Avantages</span>
              <h2 className="text-3xl font-bold text-slate-900 sm:text-4xl">Pourquoi la communauté EventGo grandit si vite</h2>
              <p className="mx-auto max-w-3xl text-base text-slate-600">
                Nous nous inspirons des meilleures plateformes de voyages communautaires pour délivrer une expérience moderne, transparente et ultra-qualitative.
              </p>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div key={feature.title} className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-slate-50/80 p-6 text-left shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-600">
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-brand-600">
                        {feature.badge}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">{feature.title}</h3>
                      <p className="mt-2 text-sm text-slate-600">{feature.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        <section id="evenements" className="mx-auto max-w-6xl px-6">
          <div className="mb-8 flex flex-col gap-3 text-center">
            <span className="text-sm font-semibold uppercase tracking-[0.3em] text-brand-600">Catalogue</span>
            <h2 className="text-3xl font-bold text-slate-900 sm:text-4xl">Les départs ouverts à la communauté</h2>
            <p className="mx-auto max-w-2xl text-base text-slate-600">
              Filtrez par thématique, destination ou période et rejoignez les groupes en train de se constituer. Chaque événement affiche la jauge pour atteindre le tarif de groupe.
            </p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <Suspense fallback={<p className="text-sm text-slate-500">Chargement des événements...</p>}>
              <EventsList />
            </Suspense>
          </div>
        </section>
        <section id="temoignages" className="bg-white py-16">
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-10 flex flex-col gap-4 text-center">
              <span className="text-sm font-semibold uppercase tracking-[0.3em] text-brand-600">Communauté</span>
              <h2 className="text-3xl font-bold text-slate-900 sm:text-4xl">Ils voyagent avec EventGo</h2>
              <p className="mx-auto max-w-3xl text-base text-slate-600">
                Associations sportives, CSE et groupes d’amis nous confient leurs sorties collectives pour profiter d’un accompagnement sur-mesure.
              </p>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              {testimonials.map((testimonial) => (
                <div key={testimonial.author} className="flex h-full flex-col gap-5 rounded-3xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
                  <p className="text-left text-lg italic text-slate-700">“{testimonial.quote}”</p>
                  <div className="mt-auto flex items-center gap-4">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-base font-semibold text-white">
                      {testimonial.initials}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{testimonial.author}</p>
                      <p className="text-xs uppercase tracking-widest text-brand-600">{testimonial.highlight}</p>
                      <p className="text-xs text-slate-500">{testimonial.role}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section id="faq" className="mx-auto max-w-5xl px-6">
          <div className="mb-10 flex flex-col gap-4 text-center">
            <span className="text-sm font-semibold uppercase tracking-[0.3em] text-brand-600">FAQ</span>
            <h2 className="text-3xl font-bold text-slate-900 sm:text-4xl">Questions fréquentes</h2>
            <p className="mx-auto max-w-2xl text-base text-slate-600">
              Tout ce qu’il faut savoir avant de rejoindre une sortie. Notre équipe support répond en moins de 24h en cas de doute.
            </p>
          </div>
          <div className="space-y-4">
            {faqs.map((faq) => (
              <div key={faq.question} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-lg font-semibold text-slate-900">{faq.question}</h3>
                <p className="mt-2 text-sm text-slate-600">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="px-6">
          <div className="mx-auto flex max-w-5xl flex-col gap-6 rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 px-8 py-12 text-center text-white shadow-xl">
            <h2 className="text-3xl font-bold sm:text-4xl">Prêt à valider votre prochain départ depuis Bordeaux ?</h2>
            <p className="mx-auto max-w-2xl text-base text-white/80">
              Créez votre compte gratuit, suivez les jauges en temps réel et bénéficiez de tarifs de groupe sur les meilleures sorties de la saison.
            </p>
            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/pre-inscription"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-base font-semibold text-brand-700 shadow-lg transition hover:bg-slate-100"
              >
                Ouvrir mon espace membre
              </Link>
              <Link
                href="#evenements"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/60 px-6 py-3 text-base font-semibold text-white transition hover:bg-white/10"
              >
                Découvrir les départs en cours
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 text-sm text-slate-500 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-semibold text-slate-900">EventGo</p>
            <p className="mt-1 text-xs text-slate-500">Inscription à des événements et sorties au départ de Bordeaux.</p>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link href="#evenements" className="transition hover:text-brand-600">
              Événements
            </Link>
            <Link href="#fonctionnement" className="transition hover:text-brand-600">
              Fonctionnement
            </Link>
            <Link href="#faq" className="transition hover:text-brand-600">
              FAQ
            </Link>
            <Link href="mailto:contact@eventgo.fr" className="transition hover:text-brand-600">
              contact@eventgo.fr
            </Link>
          </div>
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} EventGo. Tous droits réservés.</p>
        </div>
      </footer>
    </div>
  );
}
