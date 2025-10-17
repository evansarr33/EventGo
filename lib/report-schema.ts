import { z } from "zod";

const optionalDate = z.preprocess(
  (value) => {
    if (typeof value !== "string") {
      return value ?? null;
    }
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  },
  z.union([
    z
      .string()
      .refine((value) => !Number.isNaN(Date.parse(value)), {
        message: "La date fournie est invalide"
      }),
    z.null()
  ])
);

export const mediationReportSchema = z.object({
  mediator_full_name: z
    .string()
    .trim()
    .min(1, "Veuillez indiquer le nom et le prénom du médiateur."),
  mediator_email: z
    .string()
    .trim()
    .email("Veuillez renseigner une adresse e-mail professionnelle valide."),
  mediator_phone: z
    .string()
    .trim()
    .min(10, "Veuillez indiquer un numéro de téléphone professionnel."),
  structure: z
    .string()
    .trim()
    .min(1, "Veuillez préciser la structure de rattachement."),
  academy: z
    .string()
    .trim()
    .min(1, "Veuillez sélectionner l'académie concernée."),
  establishment_name: z
    .string()
    .trim()
    .min(1, "Veuillez renseigner l'établissement concerné."),
  establishment_uai: z
    .string()
    .trim()
    .min(7, "Veuillez indiquer le code UAI (7 caractères minimum)."),
  report_date: z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      message: "Veuillez indiquer une date d'intervention valide."
    }),
  intervention_type: z
    .string()
    .trim()
    .min(1, "Veuillez sélectionner la nature de l'intervention."),
  issue_summary: z
    .string()
    .trim()
    .min(10, "Le résumé doit contenir au moins 10 caractères."),
  detailed_context: z
    .string()
    .trim()
    .min(20, "Le contexte détaillé doit contenir au moins 20 caractères."),
  actions_taken: z
    .string()
    .trim()
    .min(10, "Merci de décrire les actions menées."),
  stakeholders: z
    .string()
    .trim()
    .min(5, "Merci de préciser les acteurs impliqués."),
  follow_up_required: z.boolean(),
  follow_up_deadline: optionalDate,
  follow_up_description: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null)),
  confidentiality_level: z.enum(["restreint", "diffusion-controlee", "partage-inter-academies"]),
  attachments: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null))
});

export type MediationReportInput = z.infer<typeof mediationReportSchema>;
