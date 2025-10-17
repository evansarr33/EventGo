"use client";

import { type ChangeEvent, type FormEvent, useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { mediationReportSchema, type MediationReportInput } from "@/lib/report-schema";

const initialFormState = {
  mediator_full_name: "",
  mediator_email: "",
  mediator_phone: "",
  structure: "",
  academy: "",
  establishment_name: "",
  establishment_uai: "",
  report_date: "",
  intervention_type: "",
  issue_summary: "",
  detailed_context: "",
  actions_taken: "",
  stakeholders: "",
  follow_up_required: false,
  follow_up_deadline: "",
  follow_up_description: "",
  confidentiality_level: "restreint" as MediationReportInput["confidentiality_level"],
  attachments: ""
};

type FormState = typeof initialFormState;

type FormErrors = Partial<Record<keyof FormState, string>>;

export function ReportForm() {
  const [formState, setFormState] = useState<FormState>(initialFormState);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type, checked } = event.target;
    setFormState((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value
    }));
    setFormErrors((previous) => ({ ...previous, [name]: undefined }));
    setServerError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setIsSuccess(false);

    const candidatePayload: Record<string, unknown> = {
      ...formState,
      follow_up_deadline: formState.follow_up_required ? formState.follow_up_deadline : "",
      follow_up_description: formState.follow_up_required ? formState.follow_up_description : "",
      attachments: formState.attachments
    };

    const parsed = mediationReportSchema.safeParse(candidatePayload);

    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      const mappedErrors: FormErrors = {};
      for (const [field, messages] of Object.entries(fieldErrors)) {
        if (messages && messages.length > 0) {
          mappedErrors[field as keyof FormErrors] = messages[0];
        }
      }
      setFormErrors(mappedErrors);
      return;
    }

    startTransition(async () => {
      try {
        const response = await fetch("/api/reports", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(parsed.data)
        });

        if (!response.ok) {
          const error = await response.json().catch(() => null);
          throw new Error(error?.message ?? "Une erreur est survenue lors de l’enregistrement du rapport.");
        }

        setIsSuccess(true);
        setFormState(initialFormState);
        setFormErrors({});
      } catch (error) {
        setServerError(error instanceof Error ? error.message : "Une erreur inattendue est survenue.");
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <label htmlFor="mediator_full_name" className="font-semibold text-sm text-slate-700">
            Nom et prénom du médiateur
          </label>
          <input
            id="mediator_full_name"
            name="mediator_full_name"
            type="text"
            required
            value={formState.mediator_full_name}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.mediator_full_name && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.mediator_full_name}</p>
          )}
        </div>
        <div>
          <label htmlFor="mediator_email" className="font-semibold text-sm text-slate-700">
            Adresse e-mail professionnelle
          </label>
          <input
            id="mediator_email"
            name="mediator_email"
            type="email"
            required
            value={formState.mediator_email}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.mediator_email && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.mediator_email}</p>
          )}
        </div>
        <div>
          <label htmlFor="mediator_phone" className="font-semibold text-sm text-slate-700">
            Numéro de téléphone
          </label>
          <input
            id="mediator_phone"
            name="mediator_phone"
            type="tel"
            required
            value={formState.mediator_phone}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.mediator_phone && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.mediator_phone}</p>
          )}
        </div>
        <div>
          <label htmlFor="structure" className="font-semibold text-sm text-slate-700">
            Structure de rattachement
          </label>
          <input
            id="structure"
            name="structure"
            type="text"
            required
            value={formState.structure}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.structure && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.structure}</p>
          )}
        </div>
        <div>
          <label htmlFor="academy" className="font-semibold text-sm text-slate-700">
            Académie concernée
          </label>
          <select
            id="academy"
            name="academy"
            required
            value={formState.academy}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          >
            <option value="">Sélectionnez une académie</option>
            {academies.map((academy) => (
              <option key={academy} value={academy}>
                {academy}
              </option>
            ))}
          </select>
          {formErrors.academy && <p className="mt-2 text-sm text-republicRed-600">{formErrors.academy}</p>}
        </div>
        <div>
          <label htmlFor="report_date" className="font-semibold text-sm text-slate-700">
            Date d’intervention
          </label>
          <input
            id="report_date"
            name="report_date"
            type="date"
            required
            value={formState.report_date}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.report_date && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.report_date}</p>
          )}
        </div>
        <div>
          <label htmlFor="establishment_name" className="font-semibold text-sm text-slate-700">
            Établissement concerné
          </label>
          <input
            id="establishment_name"
            name="establishment_name"
            type="text"
            required
            value={formState.establishment_name}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.establishment_name && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.establishment_name}</p>
          )}
        </div>
        <div>
          <label htmlFor="establishment_uai" className="font-semibold text-sm text-slate-700">
            Code UAI
          </label>
          <input
            id="establishment_uai"
            name="establishment_uai"
            type="text"
            required
            value={formState.establishment_uai}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 uppercase tracking-widest focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.establishment_uai && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.establishment_uai}</p>
          )}
        </div>
        <div>
          <label htmlFor="intervention_type" className="font-semibold text-sm text-slate-700">
            Nature de l’intervention
          </label>
          <select
            id="intervention_type"
            name="intervention_type"
            required
            value={formState.intervention_type}
            onChange={handleChange}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          >
            <option value="">Sélectionnez un motif</option>
            {interventionTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
          {formErrors.intervention_type && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.intervention_type}</p>
          )}
        </div>
      </section>

      <section className="grid gap-6">
        <div>
          <label htmlFor="issue_summary" className="font-semibold text-sm text-slate-700">
            Résumé de la situation
          </label>
          <textarea
            id="issue_summary"
            name="issue_summary"
            required
            value={formState.issue_summary}
            onChange={handleChange}
            rows={3}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.issue_summary && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.issue_summary}</p>
          )}
        </div>
        <div>
          <label htmlFor="detailed_context" className="font-semibold text-sm text-slate-700">
            Contexte détaillé
          </label>
          <textarea
            id="detailed_context"
            name="detailed_context"
            required
            value={formState.detailed_context}
            onChange={handleChange}
            rows={5}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.detailed_context && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.detailed_context}</p>
          )}
        </div>
        <div>
          <label htmlFor="actions_taken" className="font-semibold text-sm text-slate-700">
            Actions menées par le médiateur
          </label>
          <textarea
            id="actions_taken"
            name="actions_taken"
            required
            value={formState.actions_taken}
            onChange={handleChange}
            rows={4}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.actions_taken && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.actions_taken}</p>
          )}
        </div>
        <div>
          <label htmlFor="stakeholders" className="font-semibold text-sm text-slate-700">
            Acteurs impliqués
          </label>
          <textarea
            id="stakeholders"
            name="stakeholders"
            required
            value={formState.stakeholders}
            onChange={handleChange}
            rows={3}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.stakeholders && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.stakeholders}</p>
          )}
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm text-slate-700">Suivi complémentaire requis</span>
            <input
              id="follow_up_required"
              name="follow_up_required"
              type="checkbox"
              checked={formState.follow_up_required}
              onChange={handleChange}
              className="h-4 w-4 accent-republique-600"
            />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Cochez si une action de suivi doit être programmée avec l’établissement ou l’académie.
          </p>
        </div>
        <div>
          <label htmlFor="follow_up_deadline" className="font-semibold text-sm text-slate-700">
            Échéance de suivi
          </label>
          <input
            id="follow_up_deadline"
            name="follow_up_deadline"
            type="date"
            value={formState.follow_up_deadline}
            onChange={handleChange}
            disabled={!formState.follow_up_required}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 disabled:bg-slate-100 disabled:text-slate-500 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.follow_up_deadline && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.follow_up_deadline}</p>
          )}
        </div>
        <div className="md:col-span-2">
          <label htmlFor="follow_up_description" className="font-semibold text-sm text-slate-700">
            Modalités de suivi envisagées
          </label>
          <textarea
            id="follow_up_description"
            name="follow_up_description"
            value={formState.follow_up_description}
            onChange={handleChange}
            rows={3}
            disabled={!formState.follow_up_required}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 disabled:bg-slate-100 disabled:text-slate-500 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.follow_up_description && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.follow_up_description}</p>
          )}
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <span className="font-semibold text-sm text-slate-700">Niveau de confidentialité</span>
          <div className="mt-3 space-y-3">
            {confidentialityLevels.map((level) => (
              <label
                key={level.value}
                className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-4 hover:border-republique-400"
              >
                <input
                  type="radio"
                  name="confidentiality_level"
                  value={level.value}
                  checked={formState.confidentiality_level === level.value}
                  onChange={handleChange}
                  className="mt-1 h-4 w-4 accent-republique-600"
                />
                <span>
                  <span className="block font-semibold text-slate-800">{level.label}</span>
                  <span className="mt-1 block text-sm text-slate-600">{level.description}</span>
                </span>
              </label>
            ))}
          </div>
          {formErrors.confidentiality_level && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.confidentiality_level}</p>
          )}
        </div>
        <div>
          <label htmlFor="attachments" className="font-semibold text-sm text-slate-700">
            Pièces jointes ou références documentaires
          </label>
          <textarea
            id="attachments"
            name="attachments"
            value={formState.attachments}
            onChange={handleChange}
            rows={5}
            placeholder="Ex : Compte rendu transmis via Chorus, courrier recommandé du 12/03, etc."
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 focus:border-republique-500 focus:outline-none focus:ring-2 focus:ring-republique-200"
          />
          {formErrors.attachments && (
            <p className="mt-2 text-sm text-republicRed-600">{formErrors.attachments}</p>
          )}
        </div>
      </section>

      {serverError && (
        <div className="flex items-start gap-3 rounded-lg border border-republicRed-200 bg-republicRed-50 px-4 py-3 text-republicRed-700">
          <AlertCircle className="mt-0.5 h-5 w-5" aria-hidden="true" />
          <p className="text-sm">{serverError}</p>
        </div>
      )}

      {isSuccess && (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-5 w-5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-sm">Rapport enregistré</p>
            <p className="text-sm">Un accusé de réception a été envoyé aux équipes académiques compétentes.</p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        <button
          type="reset"
          onClick={() => {
            setFormState(initialFormState);
            setFormErrors({});
            setServerError(null);
            setIsSuccess(false);
          }}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
        >
          Effacer
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-republique-700 px-6 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-republique-800 focus:outline-none focus:ring-2 focus:ring-republique-300 focus:ring-offset-2"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Enregistrement en cours...
            </>
          ) : (
            "Enregistrer le rapport"
          )}
        </button>
      </div>
    </form>
  );
}

const academies = [
  "Aix-Marseille",
  "Amiens",
  "Besançon",
  "Bordeaux",
  "Clermont-Ferrand",
  "Corse",
  "Créteil",
  "Dijon",
  "Grenoble",
  "Guadeloupe",
  "Guyane",
  "La Réunion",
  "Lille",
  "Limoges",
  "Lyon",
  "Martinique",
  "Mayotte",
  "Montpellier",
  "Nancy-Metz",
  "Nantes",
  "Nice",
  "Normandie",
  "Orléans-Tours",
  "Paris",
  "Poitiers",
  "Reims",
  "Rennes",
  "Strasbourg",
  "Toulouse"
];

const interventionTypes = [
  { value: "conflit-individuel", label: "Conflit individuel élèves / familles" },
  { value: "conflit-collectif", label: "Conflit collectif ou climat scolaire" },
  { value: "discrimination", label: "Signalement discrimination / harcèlement" },
  { value: "handicap", label: "Inclusion et scolarisation des élèves en situation de handicap" },
  { value: "orientation", label: "Orientation, affectation ou examens" },
  { value: "ressources-humaines", label: "Gestion des ressources humaines" },
  { value: "autre", label: "Autre situation" }
];

const confidentialityLevels: Array<{
  value: MediationReportInput["confidentiality_level"];
  label: string;
  description: string;
}> = [
  {
    value: "restreint",
    label: "Diffusion restreinte",
    description: "Consultation limitée au médiateur académique et à la Dgesco."
  },
  {
    value: "diffusion-controlee",
    label: "Diffusion contrôlée",
    description: "Partage autorisé avec le rectorat et les services déconcentrés impliqués."
  },
  {
    value: "partage-inter-academies",
    label: "Partage inter-académies",
    description: "Diffusion possible dans le réseau des médiateurs pour capitalisation des pratiques."
  }
];
