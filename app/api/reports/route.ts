import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { mediationReportSchema } from "@/lib/report-schema";
import { getSupabaseServiceClient } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = mediationReportSchema.safeParse(body);

    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      return NextResponse.json(
        {
          message: "Le formulaire comporte des erreurs.",
          errors
        },
        { status: 422 }
      );
    }

    const supabase = getSupabaseServiceClient();
    const reference = `MED-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;

    const { error } = await supabase.from("mediation_reports").insert({
      reference,
      mediator_full_name: parsed.data.mediator_full_name,
      mediator_email: parsed.data.mediator_email,
      mediator_phone: parsed.data.mediator_phone,
      structure: parsed.data.structure,
      academy: parsed.data.academy,
      establishment_name: parsed.data.establishment_name,
      establishment_uai: parsed.data.establishment_uai,
      report_date: parsed.data.report_date,
      intervention_type: parsed.data.intervention_type,
      issue_summary: parsed.data.issue_summary,
      detailed_context: parsed.data.detailed_context,
      actions_taken: parsed.data.actions_taken,
      stakeholders: parsed.data.stakeholders,
      follow_up_required: parsed.data.follow_up_required,
      follow_up_deadline: parsed.data.follow_up_deadline,
      follow_up_description: parsed.data.follow_up_description,
      confidentiality_level: parsed.data.confidentiality_level,
      attachments: parsed.data.attachments
    });

    if (error) {
      throw new Error(error.message ?? "Enregistrement impossible.");
    }

    return NextResponse.json(
      {
        message: "Rapport enregistré avec succès.",
        reference
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { message: "Le corps de la requête est invalide." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        message:
            error instanceof Error
              ? error.message
              : "Une erreur inattendue est survenue lors de l’enregistrement du rapport."
      },
      { status: 500 }
    );
  }
}
