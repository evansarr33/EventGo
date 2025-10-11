import { Resend } from "resend";
import type { EventRecord, PreRegistrationRecord } from "./types";

const resendApiKey = process.env.RESEND_API_KEY;

export async function sendPreRegistrationReceipt(
  preRegistration: PreRegistrationRecord,
  event: EventRecord
) {
  if (!resendApiKey) return;
  const resend = new Resend(resendApiKey);
  await resend.emails.send({
    from: process.env.DEFAULT_FROM_EMAIL ?? "eventgo@mg.eventgo.fr",
    to: preRegistration.email,
    subject: "EventGo — Pré-inscription enregistrée",
    html: `
      <p>Bonjour ${preRegistration.full_name ?? ""},</p>
      <p>Nous avons bien reçu votre pré-inscription pour <strong>${event.title}</strong>.</p>
      <p>Plan choisi : <strong>${preRegistration.plan}</strong><br/>
      Quantité : <strong>${preRegistration.qty}</strong><br/>
      Montant estimé : <strong>${preRegistration.estimated_total.toFixed(2)} €</strong></p>
      <p>Nous vous recontactons dès que le minimum de ${event.min_to_confirm} participants est atteint.</p>
      <p>L'équipe EventGo</p>
    `
  });
}

export async function sendPaymentInvitationEmail(
  payload: {
    checkoutUrl: string;
    amount: number;
    deadline?: string;
  },
  context: {
    preRegistration: PreRegistrationRecord;
    event: EventRecord;
  }
) {
  if (!resendApiKey) return;
  const resend = new Resend(resendApiKey);
  await resend.emails.send({
    from: process.env.DEFAULT_FROM_EMAIL ?? "eventgo@mg.eventgo.fr",
    to: context.preRegistration.email,
    subject: "EventGo — Votre départ est confirmé, finalisez le paiement",
    html: `
      <p>Bonjour ${context.preRegistration.full_name ?? ""},</p>
      <p>Bonne nouvelle ! Le départ pour <strong>${context.event.title}</strong> est confirmé.</p>
      <p>Merci de finaliser votre paiement de <strong>${payload.amount.toFixed(2)} €</strong> via le lien suivant :</p>
      <p><a href="${payload.checkoutUrl}">Payer maintenant</a></p>
      ${
        payload.deadline
          ? `<p>Le paiement est attendu avant le <strong>${payload.deadline}</strong>.</p>`
          : ""
      }
      <p>L'équipe EventGo</p>
    `
  });
}

export async function sendPaymentConfirmationEmail(
  preRegistration: PreRegistrationRecord,
  event: EventRecord
) {
  if (!resendApiKey) return;
  const resend = new Resend(resendApiKey);
  await resend.emails.send({
    from: process.env.DEFAULT_FROM_EMAIL ?? "eventgo@mg.eventgo.fr",
    to: preRegistration.email,
    subject: "EventGo — Paiement confirmé ✅",
    html: `
      <p>Bonjour ${preRegistration.full_name ?? ""},</p>
      <p>Votre paiement pour <strong>${event.title}</strong> est confirmé.</p>
      <p>Nous vous partagerons prochainement les informations pratiques (horaires, point de départ, contact jour J).</p>
      <p>Merci et à très vite !</p>
    `
  });
}
