import './site.js';
import { supabase, getEventQueryParts, handleEventQueryError } from './supabaseClient.js';

const state = {
  session: null,
  profile: null,
  trips: [],
  activeThread: null,
  threadsByRegistration: {},
  loadingTrips: false,
  schema: null
};

function supervisionLabel(mode) {
  if (mode === 'autonomie') return 'En autonomie';
  return 'Accompagné EventGo';
}

function planLabel(plan) {
  switch (plan) {
    case 'event_only':
      return 'Billet seul';
    case 'transport_only':
      return 'Transport seul';
    case 'pack':
      return 'Pack complet';
    default:
      return plan;
  }
}

function statusBadge(status) {
  const map = {
    pending: { text: 'En attente', className: 'badge--warning' },
    invited_to_pay: { text: 'Paiement en cours', className: 'badge--status' },
    paid: { text: 'Payé', className: 'badge--status' },
    cancelled: { text: 'Annulé', className: 'badge--warning' }
  };
  return map[status] || { text: status, className: 'badge--warning' };
}

function formatDate(date) {
  if (!date) return 'Date à confirmer';
  const isoValue = typeof date === 'string' && date.includes('T') ? date : `${date}T00:00`;
  return new Date(isoValue).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function formatCurrency(value) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));
}

function formatDateTime(value) {
  if (!value) return 'Date à confirmer';
  const iso = typeof value === 'string' && value.includes('T') ? value : `${value}T00:00`;
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

const STATUS_GUIDES = {
  pending: {
    title: 'En cours de confirmation',
    description:
      'Invitez vos accompagnants à se pré-inscrire depuis le catalogue. Nous vous prévenons par email dès que le seuil est franchi.'
  },
  invited_to_pay: {
    title: 'Paiement à finaliser',
    description:
      'Un lien Stripe individuel a été envoyé à chaque participant. Réglez avant la date limite communiquée par email pour garantir vos places.'
  },
  paid: {
    title: 'Voyage confirmé',
    description:
      'Merci ! Votre paiement est validé. Notre équipe met en ligne le carnet de voyage et les convocations quelques jours avant le départ.'
  },
  cancelled: {
    title: 'Dossier annulé',
    description:
      'Votre pré-inscription est clôturée. Contactez-nous si vous souhaitez réouvrir ce dossier ou être positionné sur une autre date.'
  }
};

function getStatusGuide(trip) {
  return STATUS_GUIDES[trip.status] || {
    title: 'Informations en cours de mise à jour',
    description: "Notre équipe finalise les derniers détails. Vous recevrez un email dès qu'une action est requise."
  };
}

function parseSelectedAddons(rawAddons) {
  if (!rawAddons) return [];
  if (Array.isArray(rawAddons)) return rawAddons.filter(Boolean);
  try {
    const parsed = JSON.parse(rawAddons);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch (error) {
    console.warn('Impossible de parser les options complémentaires', error);
    return [];
  }
}

function describeAddons(rawAddons) {
  const addons = parseSelectedAddons(rawAddons);
  if (addons.length === 0) return 'Aucune option complémentaire sélectionnée';
  if (addons.length === 1) return '1 option complémentaire ajoutée';
  return `${addons.length} options complémentaires ajoutées`;
}

function formatInsuranceLabel(trip) {
  if (!trip.insurance_option) return 'Assurance à confirmer';
  if (trip.insurance_option === 'none') return 'Sans assurance';
  const label = trip.insurance_option === 'full' ? 'Formule totale' : 'Formule partielle';
  const amount = trip.insurance_amount ? ` (${formatCurrency(trip.insurance_amount)})` : '';
  return `${label}${amount}`;
}

function showFeedback(message, type = 'info') {
  const feedback = document.querySelector('#client-feedback');
  if (!feedback) return;
  feedback.className = `alert ${type}`;
  feedback.textContent = message;
}

function toggleViews() {
  const authSection = document.querySelector('#client-auth');
  const areaSection = document.querySelector('#client-area');
  if (!authSection || !areaSection) return;

  if (state.session) {
    authSection.hidden = true;
    areaSection.hidden = false;
  } else {
    authSection.hidden = false;
    areaSection.hidden = true;
  }
}

async function ensureProfile(session, overrides = {}) {
  if (!session?.user) {
    state.profile = null;
    return null;
  }

  const userId = session.user.id;
  const { data: rows, error } = await supabase
    .from('client_profiles')
    .select('*')
    .eq('id', userId)
    .limit(1);

  if (error) {
    console.error('Profil client', error);
  }

  let profile = rows?.[0] || null;
  const defaultPayload = {
    id: userId,
    email: session.user.email,
    full_name:
      overrides.full_name || session.user.user_metadata?.fullName || session.user.user_metadata?.full_name || null,
    loyalty_opt_in: overrides.loyalty_opt_in ?? false
  };

  if (!profile) {
    const { data: created, error: insertError } = await supabase.from('client_profiles').insert(defaultPayload).select('*').single();
    if (!insertError) {
      profile = created;
    }
  } else if (Object.keys(overrides).length > 0) {
    const { data: updated, error: updateError } = await supabase
      .from('client_profiles')
      .update(overrides)
      .eq('id', userId)
      .select('*')
      .single();
    if (!updateError) {
      profile = updated;
    }
  }

  state.profile = profile;
  renderProfile();
  return profile;
}

async function loadTrips(attempt = 0) {
  if (!state.session?.user) return;
  state.loadingTrips = true;
  renderTrips();

  const { select: eventFields, schema } = await getEventQueryParts({ includeRelations: false });
  state.schema = schema;

  const { data, error } = await supabase
    .from('pre_registrations')
    .select(
      `id,created_at,status,plan,qty,estimated_total,insurance_option,insurance_amount,base_subtotal,loyalty_opt_in,selected_addons,
       events(${eventFields}),
       support_threads(id,status,created_at)`
    )
    .eq('user_id', state.session.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    if (attempt < 3 && handleEventQueryError(error)) {
      return loadTrips(attempt + 1);
    }
    showFeedback("Impossible de charger vos pré-inscriptions pour le moment.", 'danger');
    state.loadingTrips = false;
    return;
  }

  state.trips = Array.isArray(data) ? data : [];
  state.threadsByRegistration = {};
  state.trips.forEach((trip) => {
    const thread = Array.isArray(trip.support_threads) ? trip.support_threads[0] : null;
    if (thread) {
      state.threadsByRegistration[trip.id] = thread;
    }
  });
  state.loadingTrips = false;
  renderTrips();
}

function renderProfile() {
  const emailEl = document.querySelector('#client-email');
  const loyaltyToggle = document.querySelector('#client-loyalty-toggle');
  const loyaltyStatus = document.querySelector('#loyalty-status');
  const loyaltyPoints = document.querySelector('#loyalty-points');

  if (emailEl) {
    emailEl.textContent = state.session?.user?.email || '—';
  }

  if (loyaltyToggle) {
    loyaltyToggle.checked = Boolean(state.profile?.loyalty_opt_in);
  }

  if (loyaltyStatus) {
    loyaltyStatus.textContent = state.profile?.loyalty_opt_in ? 'Actif' : 'Inactif';
  }

  if (loyaltyPoints) {
    loyaltyPoints.textContent = state.profile?.loyalty_points ?? 0;
  }
}

function renderTrips() {
  const container = document.querySelector('#client-trips');
  const counter = document.querySelector('#client-trip-count');
  if (!container) return;

  container.innerHTML = '';
  if (state.loadingTrips) {
    const loading = document.createElement('p');
    loading.className = 'help-text';
    loading.textContent = 'Chargement de vos dossiers…';
    container.appendChild(loading);
    if (counter) counter.textContent = '—';
    return;
  }

  if (state.trips.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'help-text';
    empty.textContent = "Vous n’avez pas encore de pré-inscription. Rendez-vous sur le catalogue pour lancer une expérience.";
    container.appendChild(empty);
    if (counter) counter.textContent = '0 dossier';
    return;
  }

  if (counter) counter.textContent = `${state.trips.length} dossier(s)`;

  state.trips.forEach((trip) => {
    const card = document.createElement('article');
    card.className = 'client-trip-card';

    const badge = statusBadge(trip.status);
    const event = trip.events || {};
    const supervision = supervisionLabel(event.supervision_mode);
    const startDate = event.start_date || event.date || null;
    const endDate = event.end_date || startDate;
    const statusInfo = getStatusGuide(trip);
    const thread = state.threadsByRegistration[trip.id];
    const loyaltyPoints = typeof state.profile?.loyalty_points === 'number' ? state.profile.loyalty_points : null;
    const loyaltyStatus = trip.loyalty_opt_in
      ? `Actif${loyaltyPoints !== null ? ` · ${loyaltyPoints} point(s)` : ''}`
      : 'Non activé';
    const insurance = formatInsuranceLabel(trip);
    const addonsText = describeAddons(trip.selected_addons);
    const subtotal = trip.base_subtotal ? formatCurrency(trip.base_subtotal) : 'À confirmer';
    const createdOn = trip.created_at ? formatDate(trip.created_at) : 'Date à confirmer';
    const lastExchange = thread?.created_at ? formatDateTime(thread.created_at) : null;

    card.innerHTML = `
      <header>
        <div>
          <h3 style="margin:0;">${event.title || 'Évènement à confirmer'}</h3>
          <div class="client-trip-meta">
            <span>📍 ${event.city || 'Ville à confirmer'}</span>
            <span>🗓️ ${startDate ? formatDate(startDate) : 'Dates à confirmer'}${
              endDate && endDate !== startDate ? ' → ' + formatDate(endDate) : ''
            }</span>
            <span>🧭 ${supervision}</span>
          </div>
        </div>
        <span class="badge ${badge.className}">${badge.text}</span>
      </header>
      <div class="client-trip-meta">
        <span>${planLabel(trip.plan)}</span>
        <span>${trip.qty} voyageur(s)</span>
        <span>Pré-inscrit le ${createdOn}</span>
      </div>
      <div class="client-trip-details">
        <dl>
          <div>
            <dt>Référence</dt>
            <dd><code>${trip.id}</code></dd>
          </div>
          <div>
            <dt>Programme fidélité</dt>
            <dd>${loyaltyStatus}</dd>
          </div>
          <div>
            <dt>Options & add-ons</dt>
            <dd>${addonsText}</dd>
          </div>
          <div>
            <dt>Assurance</dt>
            <dd>${insurance}</dd>
          </div>
          <div>
            <dt>Sous-total</dt>
            <dd>${subtotal}</dd>
          </div>
          <div>
            <dt>Total estimé</dt>
            <dd>${formatCurrency(trip.estimated_total)}</dd>
          </div>
        </dl>
      </div>
      <div class="client-trip-next">
        <strong>${statusInfo.title}</strong>
        <p>${statusInfo.description}</p>
        <p class="client-trip-note">${
          lastExchange
            ? `Dernier échange support le ${lastExchange}.`
            : 'Besoin d’aide ? Utilisez la messagerie intégrée pour échanger des documents ou poser vos questions.'
        }</p>
      </div>
      <div class="client-trip-actions">
        <button class="button ghost" data-action="copy-ref" data-reference="${trip.id}">Copier la référence</button>
        <button class="button" data-action="open-chat" data-registration="${trip.id}">Contacter EventGo</button>
      </div>
    `;

    container.appendChild(card);
  });
}

async function copyReference(reference, trigger) {
  if (!reference) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(reference);
    } else {
      const textArea = document.createElement('textarea');
      textArea.value = reference;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    }
    showFeedback('Référence dossier copiée dans le presse-papiers.', 'success');
    if (trigger) {
      trigger.disabled = true;
      trigger.textContent = 'Référence copiée';
      setTimeout(() => {
        trigger.disabled = false;
        trigger.textContent = 'Copier la référence';
      }, 2500);
    }
  } catch (error) {
    console.warn('Clipboard copy failed', error);
    showFeedback('Impossible de copier automatiquement la référence. Sélectionnez-la manuellement.', 'warning');
  }
}

async function signOut() {
  await supabase.auth.signOut();
  state.session = null;
  state.profile = null;
  state.trips = [];
  state.activeThread = null;
  toggleViews();
  renderProfile();
  renderTrips();
  showFeedback('Vous êtes déconnecté.', 'info');
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.target;
  const { email, password } = Object.fromEntries(new FormData(form).entries());
  if (!email || !password) {
    showFeedback('Email et mot de passe requis.', 'danger');
    return;
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    showFeedback('Connexion impossible : vérifiez vos identifiants.', 'danger');
    return;
  }
  state.session = data.session;
  await ensureProfile(state.session);
  toggleViews();
  renderProfile();
  await loadTrips();
  showFeedback('Connexion réussie, bienvenue dans votre espace.', 'success');
}

async function handleSignup(event) {
  event.preventDefault();
  const form = event.target;
  const { fullName, email, password } = Object.fromEntries(new FormData(form).entries());
  if (!fullName || !email || !password) {
    showFeedback('Tous les champs sont requis pour créer un compte.', 'danger');
    return;
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } }
  });
  if (error) {
    showFeedback(error.message || 'Création impossible pour le moment.', 'danger');
    return;
  }
  if (!data.session) {
    showFeedback('Compte créé. Merci de confirmer votre email avant de vous connecter.', 'warning');
    return;
  }
  state.session = data.session;
  await ensureProfile(state.session, { full_name: fullName });
  toggleViews();
  renderProfile();
  await loadTrips();
  showFeedback('Compte créé et connecté. Bon voyage avec EventGo !', 'success');
}

async function toggleLoyalty(event) {
  if (!state.session?.user) return;
  const enabled = event.target.checked;
  const { error } = await supabase
    .from('client_profiles')
    .update({ loyalty_opt_in: enabled })
    .eq('id', state.session.user.id);
  if (error) {
    showFeedback('Impossible de mettre à jour le programme fidélité.', 'danger');
    event.target.checked = !enabled;
    return;
  }
  state.profile = { ...state.profile, loyalty_opt_in: enabled };
  renderProfile();
  showFeedback(enabled ? 'Programme fidélité activé ✅' : 'Programme fidélité désactivé.', 'success');
}

async function openChat(registrationId) {
  if (!state.session?.user) {
    showFeedback('Connectez-vous pour contacter EventGo.', 'danger');
    return;
  }
  const selectedTrip = state.trips.find((trip) => trip.id === registrationId);
  if (!selectedTrip) return;

  let thread = state.threadsByRegistration[registrationId];
  if (!thread) {
    const { data: threadData, error: threadError } = await supabase
      .from('support_threads')
      .upsert({ user_id: state.session.user.id, pre_registration_id: registrationId }, { onConflict: 'pre_registration_id' })
      .select('id,status,pre_registration_id')
      .single();
    if (threadError) {
      console.warn('Support thread upsert', threadError);
      const { data: existingThread, error: fetchError } = await supabase
        .from('support_threads')
        .select('id,status,pre_registration_id')
        .eq('pre_registration_id', registrationId)
        .maybeSingle();
      if (fetchError || !existingThread) {
        showFeedback('Impossible d’ouvrir la messagerie pour ce voyage.', 'danger');
        return;
      }
      thread = existingThread;
    } else {
      thread = threadData;
    }
    state.threadsByRegistration[registrationId] = thread;
  }

  state.activeThread = thread;
  document.querySelector('#client-chat')?.removeAttribute('hidden');
  document.querySelector('#chat-title').textContent = selectedTrip.events?.title || 'Évènement';
  document.querySelector('#chat-context').textContent = `Référence ${registrationId} · ${planLabel(selectedTrip.plan)} · ${
    selectedTrip.qty
  } participant(s)`;
  await loadMessages(thread.id);
}

async function loadMessages(threadId) {
  const container = document.querySelector('#chat-messages');
  if (!container) return;
  container.innerHTML = '';

  const { data, error } = await supabase
    .from('support_messages')
    .select('id,author_type,message,created_at')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error(error);
    showFeedback('Impossible de récupérer les messages pour le moment.', 'danger');
    return;
  }

  if (!data || data.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'help-text';
    empty.textContent = 'Aucun échange pour le moment. Dites-nous comment nous pouvons vous aider.';
    container.appendChild(empty);
    return;
  }

  data.forEach((message) => {
    const item = document.createElement('div');
    item.className = `chat-message ${message.author_type === 'staff' ? 'staff' : 'client'}`;
    item.innerHTML = `
      <div>${message.message}</div>
      <time>${new Date(message.created_at).toLocaleString('fr-FR')}</time>
    `;
    container.appendChild(item);
  });
  container.scrollTop = container.scrollHeight;
}

async function sendMessage(event) {
  event.preventDefault();
  if (!state.activeThread?.id) return;
  const form = event.target;
  const input = form.message;
  const message = input.value.trim();
  if (!message) return;

  const payload = {
    thread_id: state.activeThread.id,
    author_type: 'client',
    message
  };

  const { error } = await supabase.from('support_messages').insert(payload);
  if (error) {
    console.error(error);
    showFeedback('Impossible d’envoyer le message.', 'danger');
    return;
  }

  input.value = '';
  await loadMessages(state.activeThread.id);
}

function closeChat() {
  const chat = document.querySelector('#client-chat');
  if (chat) chat.setAttribute('hidden', '');
  state.activeThread = null;
}

async function bootstrap() {
  const { data } = await supabase.auth.getSession();
  state.session = data.session;
  toggleViews();
  if (state.session) {
    await ensureProfile(state.session);
    await loadTrips();
  }

  supabase.auth.onAuthStateChange(async (_event, session) => {
    state.session = session;
    toggleViews();
    if (session) {
      await ensureProfile(session);
      await loadTrips();
    } else {
      state.profile = null;
      state.trips = [];
      renderProfile();
      renderTrips();
    }
  });

  const loginForm = document.querySelector('#client-login-form');
  const signupForm = document.querySelector('#client-signup-form');
  const loyaltyToggle = document.querySelector('#client-loyalty-toggle');
  const signoutButton = document.querySelector('#client-signout');
  const chatForm = document.querySelector('#chat-form');
  const chatClose = document.querySelector('#chat-close');

  loginForm?.addEventListener('submit', handleLogin);
  signupForm?.addEventListener('submit', handleSignup);
  loyaltyToggle?.addEventListener('change', toggleLoyalty);
  signoutButton?.addEventListener('click', signOut);
  chatForm?.addEventListener('submit', sendMessage);
  chatClose?.addEventListener('click', closeChat);

  document.body.addEventListener('click', (event) => {
    const openChatTrigger = event.target.closest('button[data-action="open-chat"]');
    if (openChatTrigger) {
      const registration = openChatTrigger.getAttribute('data-registration');
      openChat(registration);
      return;
    }

    const copyTrigger = event.target.closest('button[data-action="copy-ref"]');
    if (copyTrigger) {
      const reference = copyTrigger.getAttribute('data-reference');
      copyReference(reference, copyTrigger);
    }
  });
}

bootstrap();
