import './site.js';
import { supabase, getEventQueryParts, handleEventQueryError } from './supabaseClient.js';

const form = document.querySelector('#tracking-form');
const feedback = document.querySelector('#tracking-feedback');
const resultSection = document.querySelector('#tracking-result');
const timelineContainer = document.querySelector('#tracking-timeline');

const statusLabels = {
  pending: 'En attente de confirmation',
  invited_to_pay: 'Paiement à finaliser',
  paid: 'Paiement confirmé',
  cancelled: 'Annulé'
};

const statusMessages = {
  pending: "Nous vous informerons dès que le minimum de participants sera atteint. Pensez à inviter vos amis à se pré-inscrire !",
  invited_to_pay:
    'Un email contenant un lien Stripe individuel vous a été envoyé. Veuillez régler avant la date limite pour sécuriser votre place.',
  paid: 'Merci ! Votre paiement est confirmé. Vous recevrez les informations pratiques détaillées quelques jours avant le départ.',
  cancelled: 'Votre pré-inscription a été annulée. Contactez-nous si vous pensez que cela est une erreur ou si vous souhaitez être réintégré.'
};

const hintMessages = {
  pending: 'Vous pouvez modifier vos informations en répondant à l’email de confirmation reçu après votre pré-inscription.',
  invited_to_pay: 'Besoin de renvoyer le lien de paiement ? Contactez-nous à hello@eventgo.fr en indiquant votre référence.',
  paid: 'Un reçu Stripe a été envoyé à votre adresse email. Vérifiez vos spams si vous ne le voyez pas.',
  cancelled: 'Notre équipe reste disponible pour étudier une solution alternative (autre départ, remboursement, etc.).'
};

const TIMELINE_STEPS = [
  { key: 'pending', label: 'Pré-inscription enregistrée' },
  { key: 'invited_to_pay', label: 'Invitation de paiement' },
  { key: 'paid', label: 'Paiement confirmé' },
  { key: 'completed', label: 'Départ organisé' }
];

function formatDate(date) {
  if (!date) return '';
  const value = typeof date === 'string' && date.includes('T') ? date : `${date}T00:00`;
  return new Date(value).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
}

function parseDateValue(value) {
  if (!value) return null;
  const stringValue = value.toString();
  const iso = stringValue.includes('T') ? stringValue : `${stringValue}T00:00`;
  return new Date(iso);
}

function formatCurrency(value) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));
}

function supervisionLabel(mode) {
  if (mode === 'autonomie') return 'En autonomie';
  if (mode === 'accompagne') return 'Accompagné par EventGo';
  return 'Encadrement à préciser';
}

function computeEventRange(event, nights) {
  let start = event?.start_date || event?.date || null;
  let end = event?.end_date || start;
  if (nights?.length) {
    const sorted = nights
      .map((night) => night.key?.replace('night-', ''))
      .filter(Boolean)
      .sort();
    const latest = sorted[sorted.length - 1];
    if (latest) {
      const endDate = parseDateValue(latest);
      endDate.setDate(endDate.getDate() + 1);
      end = endDate.toISOString().slice(0, 10);
    }
    if (!start && sorted.length > 0) {
      start = sorted[0];
    }
  }
  return { start, end };
}

function formatRange(start, end) {
  if (!start) return 'Dates à confirmer';
  if (!end || end === start) {
    return formatDate(start);
  }
  const startDate = parseDateValue(start);
  const endDate = parseDateValue(end);
  const sameMonth = startDate.getMonth() === endDate.getMonth();
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const startOptions = { day: '2-digit', month: sameMonth ? undefined : 'long', year: sameYear ? undefined : 'numeric' };
  const endOptions = { day: '2-digit', month: 'long', year: 'numeric' };
  return `Du ${startDate.toLocaleDateString('fr-FR', startOptions)} au ${endDate.toLocaleDateString('fr-FR', endOptions)}`;
}

function mapPlan(plan) {
  switch (plan) {
    case 'transport_only':
      return 'Transport seul';
    case 'pack':
      return 'Pack (Billet + Transport)';
    default:
      return 'Billet / expérience seule';
  }
}

function buildTimeline(status, invitedAt) {
  if (!timelineContainer) return;
  const progressMap = { pending: 0, invited_to_pay: 1, paid: 2, completed: 3 };
  const currentStatus = status === 'cancelled' ? 'pending' : status;
  const progressIndex = progressMap[currentStatus] ?? 0;
  timelineContainer.innerHTML = '';

  TIMELINE_STEPS.forEach((step, index) => {
    const stepElement = document.createElement('div');
    stepElement.className = 'progress-step';

    if (status === 'cancelled' && index > 0) {
      stepElement.classList.add('is-cancelled');
    } else if (index < progressIndex) {
      stepElement.classList.add('is-complete');
    } else if (index === progressIndex) {
      stepElement.classList.add('is-current');
    } else {
      stepElement.classList.add('is-upcoming');
    }

    const label = document.createElement('span');
    label.textContent = step.label;
    stepElement.appendChild(label);

    if (step.key === 'invited_to_pay' && invitedAt) {
      const hint = document.createElement('small');
      hint.textContent = `Invitation envoyée le ${formatDate(invitedAt)}`;
      stepElement.appendChild(hint);
    }

    timelineContainer.appendChild(stepElement);
  });
}

function parseAddons(rawAddons) {
  if (!rawAddons) return [];
  if (Array.isArray(rawAddons)) return rawAddons;
  try {
    const parsed = JSON.parse(rawAddons);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn('Impossible de parser les add-ons', error);
    return [];
  }
}

function mapAddons(selected, event) {
  if (!selected.length) return 'Aucune option supplémentaire';
  const dictionary = {};
  (event?.event_addons || []).forEach((item) => {
    dictionary[item.key] = item.label;
  });

  const labels = selected.map((key) => dictionary[key] || key);
  return labels.join(', ');
}

function mapTransport(transportKey, event) {
  if (!transportKey) return 'Non sélectionné';
  const transport = (event?.event_transports || []).find((item) => item.key === transportKey);
  return transport ? transport.label : transportKey;
}

function mapPickup(pickupKey, event) {
  if (!pickupKey) return 'À préciser';
  const pickup = (event?.pickup_points || []).find((item) => item.key === pickupKey);
  return pickup ? pickup.label : pickupKey;
}

function renderTracking(data) {
  if (!resultSection) return;
  const event = data.events;
  const nights = (event?.event_addons || []).filter((item) => item.key?.startsWith('night-'));
  const { start, end } = computeEventRange(event, nights);

  document.querySelector('#tracking-event-title').textContent = event?.title || 'Évènement à venir';
  document.querySelector('#tracking-event-dates').textContent = `${formatRange(start, end)} · ${supervisionLabel(
    event?.supervision_mode
  )}`;
  document.querySelector('#tracking-reference').textContent = data.id;
  document.querySelector('#tracking-status').textContent = statusLabels[data.status] || data.status;
  document.querySelector('#tracking-updated').textContent = formatDate(data.updated_at || data.created_at);
  document.querySelector('#tracking-plan').textContent = mapPlan(data.plan);
  document.querySelector('#tracking-qty').textContent = `${data.qty} participant(s)`;
  document.querySelector('#tracking-transport').textContent = mapTransport(data.transport_key, event);
  document.querySelector('#tracking-pickup').textContent = mapPickup(data.pickup_key, event);
  document.querySelector('#tracking-addons').textContent = mapAddons(parseAddons(data.selected_addons), event);
  document.querySelector('#tracking-total').textContent = formatCurrency(data.estimated_total);
  document.querySelector('#tracking-insurance').textContent =
    data.insurance_option === 'full'
      ? 'Totale 35% — remboursement 100% pour tout motif'
      : 'Partielle 25% — accident, hospitalisation, convocation';
  document.querySelector('#tracking-loyalty').textContent = data.loyalty_opt_in
    ? 'Activé — points crédités après paiement'
    : 'Non activé';
  document.querySelector('#tracking-next-steps').textContent = statusMessages[data.status] || '';
  document.querySelector('#tracking-hint').textContent = hintMessages[data.status] || '';

  const invitedAt = data.status === 'invited_to_pay' ? data.updated_at : null;
  buildTimeline(data.status, invitedAt);
  resultSection.hidden = false;
  resultSection.scrollIntoView({ behavior: 'smooth' });
}

async function lookup(reference, email, attempt = 0) {
  if (feedback) {
    feedback.className = '';
    feedback.textContent = '';
  }
  resultSection.hidden = true;
  if (timelineContainer) {
    timelineContainer.innerHTML = '';
  }

  const normalizedEmail = email.trim().toLowerCase();
  const { select: eventSelect } = await getEventQueryParts();

  let query = supabase
    .from('pre_registrations')
    .select(
      `id,status,qty,plan,transport_key,pickup_key,selected_addons,estimated_total,created_at,updated_at,payment_intent_id,insurance_option,insurance_amount,base_subtotal,loyalty_opt_in,
       events(${eventSelect})`
    )
    .ilike('email', normalizedEmail);

  if (reference.length >= 8 && reference.length < 36) {
    query = query.like('id', `${reference}%`);
  } else {
    query = query.eq('id', reference);
  }

  const { data, error } = await query.order('created_at', { ascending: false }).limit(1).maybeSingle();

  if (error) {
    console.error(error);
    if (attempt < 3 && handleEventQueryError(error)) {
      return lookup(reference, email, attempt + 1);
    }
  }

  if (error || !data) {
    if (feedback) {
      feedback.className = 'alert danger';
      feedback.textContent = "Impossible de trouver votre dossier. Vérifiez la référence et l’email utilisés lors de la pré-inscription.";
    }
    return;
  }

  renderTracking(data);
}

if (form) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const reference = String(formData.get('reference') || '').trim();
    const email = String(formData.get('email') || '').trim();

    if (reference.length < 8 || !email) {
      if (feedback) {
        feedback.className = 'alert danger';
        feedback.textContent = 'Merci de renseigner votre référence complète et votre email.';
      }
      return;
    }

    lookup(reference, email);
  });
}
