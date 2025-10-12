import './site.js';
import { supabase, getEventQueryParts, handleEventQueryError } from './supabaseClient.js';

const state = {
  eventId: null,
  event: null,
  stats: { pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0, total: 0 },
  loading: true,
  error: '',
  session: null,
  profile: null,
  schema: null
};

const pageFeedback = document.querySelector('#page-feedback');

function setFeedback(message, variant = 'danger') {
  if (!pageFeedback) return;
  if (!message) {
    pageFeedback.hidden = true;
    pageFeedback.className = '';
    pageFeedback.textContent = '';
    return;
  }
  pageFeedback.hidden = false;
  pageFeedback.className = `alert ${variant}`;
  pageFeedback.textContent = message;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));
}

function roundAmount(value) {
  const numeric = Number(value || 0);
  return Math.round((numeric + Number.EPSILON) * 100) / 100;
}

function parseDateValue(value) {
  if (!value) return null;
  const stringValue = value.toString();
  const iso = stringValue.includes('T') ? stringValue : `${stringValue}T00:00`;
  return new Date(iso);
}

function formatDate(date, options = {}) {
  if (!date) return '';
  const isoValue = typeof date === 'string' ? (date.includes('T') ? date : `${date}T00:00`) : date.toISOString();
  return new Date(isoValue).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    ...options
  });
}

function formatRange(start, end) {
  if (!start) return 'Dates à confirmer';
  if (!end || end === start) {
    return formatDate(start, { weekday: 'long' });
  }
  const startDate = parseDateValue(start);
  const endDate = parseDateValue(end);
  if (!startDate || !endDate) return 'Dates à confirmer';
  const sameMonth = startDate.getMonth() === endDate.getMonth();
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const startOptions = { day: '2-digit', month: sameMonth ? undefined : 'long', year: sameYear ? undefined : 'numeric' };
  return `Du ${startDate.toLocaleDateString('fr-FR', startOptions)} au ${endDate.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  })}`;
}

function slugify(text) {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

function supervisionLabel(mode) {
  if (mode === 'autonomie') return 'En autonomie';
  return 'Accompagné par EventGo';
}

function parseNight(addon) {
  const match = addon.key?.match(/^night-(\d{4}-\d{2}-\d{2})/);
  let date = match ? match[1] : null;
  if (!date) {
    const fallback = addon.label.match(/(\d{2}\/\d{2}\/\d{4})/);
    if (fallback) {
      const [day, month, year] = fallback[1].split('/');
      date = `${year}-${month}-${day}`;
    }
  }
  return {
    id: addon.id,
    key: addon.key || `night-${slugify(addon.label)}`,
    label: addon.label,
    price: Number(addon.price || 0),
    type: 'night',
    date
  };
}

function normalizeEvent(raw) {
  const transports = Array.isArray(raw.event_transports)
    ? raw.event_transports.map((item) => ({
        id: item.id,
        key: item.key,
        label: item.label,
        price: Number(item.price || 0)
      }))
    : [];

  const pickupPoints = Array.isArray(raw.pickup_points)
    ? raw.pickup_points.map((item) => ({
        id: item.id,
        key: item.key,
        label: item.label
      }))
    : [];

  const rawAddons = Array.isArray(raw.event_addons) ? raw.event_addons : [];
  const nights = rawAddons.filter((item) => item.key?.startsWith('night-')).map(parseNight);
  const extras = rawAddons
    .filter((item) => !item.key?.startsWith('night-'))
    .map((item) => ({
      id: item.id,
      key: item.key || slugify(item.label),
      label: item.label,
      price: Number(item.price || 0),
      type: 'addon'
    }));

  const itinerary = Array.isArray(raw.event_itinerary_days)
    ? raw.event_itinerary_days
        .slice()
        .sort((a, b) => Number(a.day_index) - Number(b.day_index))
        .map((day) => ({
          id: day.id,
          index: Number(day.day_index || 0),
          title: day.title,
          summary: day.summary,
          date: day.date
        }))
    : [];

  let startDate = raw.start_date || raw.date || null;
  let endDate = raw.end_date || startDate;
  if (nights.length > 0) {
    const earliestNight = nights
      .map((night) => night.date)
      .filter(Boolean)
      .sort()
      .shift();
    if (!startDate && earliestNight) {
      startDate = earliestNight;
    }
    const latestNight = nights
      .map((night) => night.date)
      .filter(Boolean)
      .sort()
      .pop();
    if (latestNight) {
      const end = new Date(`${latestNight}T00:00`);
      end.setDate(end.getDate() + 1);
      endDate = end.toISOString().slice(0, 10);
    }
  }

  return {
    id: raw.id,
    title: raw.title,
    city: raw.city,
    startDate,
    endDate,
    category: raw.category,
    image: raw.image_url,
    description: raw.description || 'Les détails de cet évènement seront précisés prochainement.',
    minToConfirm: raw.min_to_confirm,
    maxSeats: raw.max_seats,
    basePrice: Number(raw.base_price || 0),
    status: raw.status,
    supervisionMode: raw.supervision_mode || 'accompagne',
    organizerLabel: raw.organizer_label || 'EventGo',
    transports,
    pickupPoints,
    nights,
    addons: extras,
    itinerary,
    options: [...nights, ...extras]
  };
}

function renderTimeline(event) {
  const container = document.querySelector('#event-timeline');
  const empty = document.querySelector('#event-timeline-empty');
  if (!container) return;
  container.innerHTML = '';

  const nodes = [];
  if (event.itinerary.length > 0) {
    event.itinerary.forEach((step) => {
      nodes.push({
        title: step.title,
        caption: step.date
          ? `${formatDate(step.date, { weekday: 'long', day: '2-digit', month: 'long' })} — ${step.summary || 'Programme détaillé à venir'}`
          : step.summary || 'Programme détaillé à venir'
      });
    });
  }
  event.nights.forEach((night) => {
    nodes.push({
      title: night.label,
      caption: night.date ? formatDate(night.date, { weekday: 'long', day: '2-digit', month: 'long' }) : 'Nuitée optionnelle'
    });
  });

  if (nodes.length === 0) {
    if (empty) empty.hidden = false;
    return;
  }

  if (empty) empty.hidden = true;
  nodes.slice(0, 6).forEach((item) => {
    const row = document.createElement('div');
    row.className = 'timeline-row';
    row.innerHTML = `
      <span class="timeline-marker"></span>
      <div class="timeline-content">
        <span class="timeline-title">${item.title}</span>
        <span class="timeline-caption">${item.caption}</span>
      </div>
    `;
    container.appendChild(row);
  });
}

function updateHero(event) {
  document.querySelector('#event-title').textContent = event.title;
  const descriptionEl = document.querySelector('#event-description');
  if (descriptionEl) descriptionEl.textContent = event.description;
  document.querySelector('#event-city').textContent = event.city;
  document.querySelector('#event-dates').textContent = formatRange(event.startDate, event.endDate);
  document.querySelector('#event-supervision').textContent = supervisionLabel(event.supervisionMode);

  const tagsContainer = document.querySelector('#event-tags');
  if (tagsContainer) {
    const tags = [event.category, event.organizerLabel, supervisionLabel(event.supervisionMode)];
    tagsContainer.innerHTML = tags
      .map((tag) => `<span class="chip">${tag}</span>`)
      .join('');
  }

  const total = state.stats.total || 0;
  const min = Number(event.minToConfirm || 0);
  const progress = min > 0 ? Math.min(100, Math.round((total / min) * 100)) : 0;
  const bar = document.querySelector('#event-progress-bar');
  if (bar) {
    bar.style.width = `${progress}%`;
  }
  const progressLabel = document.querySelector('#event-progress-label');
  if (progressLabel) {
    if (min > 0) {
      progressLabel.textContent = `${progress}% du seuil minimum (${total}/${min} places)`;
    } else {
      progressLabel.textContent = `${total} pré-inscrit(s) suivis`;
    }
  }
  const quotaLabel = document.querySelector('#event-quota');
  if (quotaLabel) {
    const remaining = Math.max(event.maxSeats - total, 0);
    quotaLabel.textContent = `${remaining} places restantes sur ${event.maxSeats}`;
  }

  renderTimeline(event);
}

function renderTransports(event) {
  const container = document.querySelector('#transport-options');
  if (!container) return;
  container.innerHTML = '';

  if (!event.transports || event.transports.length === 0) {
    container.innerHTML = '<p class="alert warning">Pas d’option transport proposée pour cet évènement.</p>';
    return;
  }

  event.transports.forEach((transport, index) => {
    const wrapper = document.createElement('label');
    wrapper.className = 'collection-item';
    wrapper.innerHTML = `
      <div>
        <strong>${transport.label}</strong>
        <span style="display:block;color:var(--text-muted);font-size:0.85rem;">${transport.key}</span>
      </div>
      <div style="font-weight:600;">${formatCurrency(transport.price)}</div>
      <div class="collection-item__actions">
        <input type="radio" name="transport" value="${transport.key}" ${index === 0 ? 'checked' : ''} />
      </div>
    `;
    container.appendChild(wrapper);
  });
}

function renderAddons(event) {
  const container = document.querySelector('#addons-options');
  if (!container) return;
  container.innerHTML = '';

  if (!event.options || event.options.length === 0) {
    container.innerHTML = '<p class="alert warning">Aucune nuitée ni add-on pour cet évènement.</p>';
    return;
  }

  event.options.forEach((option) => {
    const wrapper = document.createElement('label');
    wrapper.className = 'collection-item';
    wrapper.innerHTML = `
      <div>
        <strong>${option.label}</strong>
        <span style="display:block;color:var(--text-muted);font-size:0.85rem;">
          ${
            option.type === 'night'
              ? option.date
                ? `Nuit du ${formatDate(option.date, { weekday: 'long', day: '2-digit', month: 'long' })}`
                : 'Nuitée optionnelle'
              : 'Surclassement'
          }
        </span>
      </div>
      <div style="font-weight:600;">${formatCurrency(option.price)}</div>
      <div class="collection-item__actions">
        <input type="checkbox" value="${option.key}" name="addon" />
      </div>
    `;
    container.appendChild(wrapper);
  });
}

function configurePickupSelect(event) {
  const select = document.querySelector('#pickup');
  if (!select) return;
  select.innerHTML = '';

  if (!event.pickupPoints || event.pickupPoints.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Point communiqué ultérieurement';
    select.appendChild(option);
    select.disabled = true;
    return;
  }

  event.pickupPoints.forEach((point, index) => {
    const option = document.createElement('option');
    option.value = point.key;
    option.textContent = point.label;
    if (index === 0) option.selected = true;
    select.appendChild(option);
  });
  select.disabled = false;
}

function enforcePlanAvailability(event) {
  const radios = Array.from(document.querySelectorAll('input[name="plan"]'));
  const hasTransport = event.transports && event.transports.length > 0;

  radios.forEach((radio) => {
    if (radio.value === 'event_only') {
      radio.disabled = false;
      return;
    }
    radio.disabled = !hasTransport;
    if (!hasTransport) {
      radio.checked = false;
    }
  });

  if (!hasTransport) {
    const eventOnly = radios.find((radio) => radio.value === 'event_only');
    if (eventOnly) eventOnly.checked = true;
  } else if (!radios.some((radio) => radio.checked)) {
    const eventOnly = radios.find((radio) => radio.value === 'event_only');
    if (eventOnly) eventOnly.checked = true;
  }
}

function getFormState() {
  const form = document.querySelector('#pre-registration-form');
  if (!form) return { plan: 'event_only', transport: '', pickup: '', qty: 1, addons: [], insurance: 'partial', loyalty: false };
  const plan = form.plan.value;
  const transportRadio = form.querySelector('input[name="transport"]:checked');
  const transport = transportRadio ? transportRadio.value : '';
  const pickup = form.pickup.value;
  const qty = Number(form.qty.value || 1);
  const addons = Array.from(form.querySelectorAll('input[name="addon"]:checked')).map((input) => input.value);
  const insuranceInput = form.querySelector('input[name="insurance"]:checked');
  const insurance = insuranceInput ? insuranceInput.value : 'partial';
  const loyalty = Boolean(form.querySelector('#loyalty-optin')?.checked);
  return { plan, transport, pickup, qty, addons, insurance, loyalty };
}

function summarizeAddons(addons) {
  if (addons.length === 0) return 'Aucun';
  const nights = addons.filter((addon) => addon.type === 'night');
  const extras = addons.filter((addon) => addon.type === 'addon');
  const parts = [];
  if (nights.length) parts.push(`${nights.length} nuitée(s)`);
  if (extras.length) parts.push(extras.map((addon) => addon.label).join(', '));
  return parts.join(' + ');
}

function calculatePricing(event, plan, transportKey, addonsKeys, qty, insuranceOption = 'partial') {
  const transport = event.transports.find((item) => item.key === transportKey);
  const addons = event.options.filter((item) => addonsKeys.includes(item.key));

  let perPerson = 0;
  if (plan === 'event_only') perPerson += Number(event.basePrice || 0);
  if (plan === 'transport_only' && transport) perPerson += Number(transport.price || 0);
  if (plan === 'pack') {
    perPerson += Number(event.basePrice || 0);
    if (transport) perPerson += Number(transport.price || 0);
  }
  addons.forEach((addon) => {
    perPerson += Number(addon.price || 0);
  });

  perPerson = roundAmount(perPerson);
  const subtotal = roundAmount(perPerson * qty);
  const insuranceRate = insuranceOption === 'full' ? 0.35 : 0.25;
  const insuranceAmount = roundAmount(subtotal * insuranceRate);
  const total = roundAmount(subtotal + insuranceAmount);

  return { perPerson, subtotal, total, addons, transport, insuranceRate, insuranceAmount };
}

function updateSummary() {
  if (!state.event) return;
  const { plan, transport, qty, addons, insurance } = getFormState();
  const pricing = calculatePricing(state.event, plan, transport, addons, qty, insurance);

  document.querySelector('#summary-title').textContent = state.event.title;
  document.querySelector('#summary-plan').textContent =
    plan === 'event_only' ? 'Billet seul' : plan === 'transport_only' ? 'Transport seul' : 'Pack (Billet + Transport)';
  document.querySelector('#summary-qty').textContent = `${qty} participant(s)`;
  document.querySelector('#summary-transport').textContent = pricing.transport ? pricing.transport.label : '—';
  document.querySelector('#summary-addons').textContent = summarizeAddons(pricing.addons);
  document.querySelector('#summary-price').textContent = formatCurrency(pricing.perPerson);
  document.querySelector('#summary-insurance').textContent = `${Math.round(pricing.insuranceRate * 100)}% · ${formatCurrency(
    pricing.insuranceAmount
  )}`;
  document.querySelector('#summary-total').textContent = formatCurrency(pricing.total);
}

function updateAccountIndicator() {
  const emailEl = document.querySelector('#account-email');
  if (emailEl) {
    emailEl.textContent = state.session?.user?.email || '—';
  }
  const loyaltyCheckbox = document.querySelector('#loyalty-optin');
  if (loyaltyCheckbox && state.session) {
    loyaltyCheckbox.disabled = false;
    loyaltyCheckbox.checked = Boolean(state.profile?.loyalty_opt_in);
  } else if (loyaltyCheckbox && !state.session) {
    loyaltyCheckbox.checked = false;
    loyaltyCheckbox.disabled = true;
  }
}

function toggleAccountView() {
  const banner = document.querySelector('#account-banner');
  const loginForm = document.querySelector('#auth-login-form');
  const signupForm = document.querySelector('#auth-signup-form');
  const tabs = document.querySelectorAll('.auth-tab');

  if (state.session) {
    if (banner) banner.hidden = false;
    loginForm?.setAttribute('hidden', '');
    signupForm?.setAttribute('hidden', '');
    tabs.forEach((tab) => tab.setAttribute('disabled', 'disabled'));
  } else {
    if (banner) banner.hidden = true;
    tabs.forEach((tab) => tab.removeAttribute('disabled'));
    const activeTab = document.querySelector('.auth-tab.is-active')?.getAttribute('data-auth-tab') || 'login';
    if (activeTab === 'login') {
      loginForm?.removeAttribute('hidden');
      signupForm?.setAttribute('hidden', '');
    } else {
      signupForm?.removeAttribute('hidden');
      loginForm?.setAttribute('hidden', '');
    }
  }
  updateAccountIndicator();
  updateSummary();
}

async function ensureProfile(session, overrides = {}) {
  if (!session?.user) {
    state.profile = null;
    return null;
  }
  const userId = session.user.id;
  const { data: existingRows, error } = await supabase
    .from('client_profiles')
    .select('*')
    .eq('id', userId)
    .limit(1);

  if (error) {
    console.error('Erreur profil client', error);
  }

  let profile = existingRows?.[0] || null;
  const baseFullName =
    overrides.full_name || session.user.user_metadata?.fullName || session.user.user_metadata?.full_name || null;

  if (!profile) {
    const insertPayload = {
      id: userId,
      email: session.user.email,
      full_name: baseFullName,
      loyalty_opt_in: overrides.loyalty_opt_in ?? false
    };
    const { data: created, error: insertError } = await supabase.from('client_profiles').insert(insertPayload).select('*').single();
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
  updateAccountIndicator();
  return profile;
}

function setAuthFeedback(message, variant = 'danger') {
  const feedback = document.querySelector('#auth-feedback');
  if (!feedback) return;
  if (!message) {
    feedback.className = '';
    feedback.textContent = '';
    return;
  }
  feedback.className = `alert ${variant}`;
  feedback.textContent = message;
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.target;
  setAuthFeedback('');

  const email = form.email.value.trim();
  const password = form.password.value;

  if (!email || !password) {
    setAuthFeedback('Email et mot de passe requis.');
    return;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    setAuthFeedback("Identifiants invalides ou compte inexistant.");
    return;
  }

  state.session = data.session;
  await ensureProfile(data.session);
  setAuthFeedback('Connexion réussie. Vous pouvez finaliser votre pré-inscription.', 'success');
  toggleAccountView();
}

async function handleSignup(event) {
  event.preventDefault();
  const form = event.target;
  setAuthFeedback('');

  const fullName = form.fullName.value.trim();
  const email = form.email.value.trim();
  const password = form.password.value;

  if (!fullName || !email || !password) {
    setAuthFeedback('Merci de renseigner tous les champs pour créer votre compte.');
    return;
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } }
  });

  if (error) {
    setAuthFeedback(error.message || "Impossible de créer le compte pour le moment.");
    return;
  }

  if (!data.session) {
    setAuthFeedback('Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse.', 'warning');
    return;
  }

  state.session = data.session;
  await ensureProfile(data.session, { full_name: fullName });
  setAuthFeedback('Compte créé et connecté. Vous pouvez sélectionner vos options.', 'success');
  toggleAccountView();
}

function validateForm() {
  const form = document.querySelector('#pre-registration-form');
  const { plan, transport, qty } = getFormState();
  const errors = [];

  if (!state.session) {
    errors.push('Merci de vous connecter à votre compte EventGo pour poursuivre.');
  }

  if (plan !== 'event_only' && !transport) {
    errors.push('Merci de sélectionner une option de transport.');
  }

  if (qty < 1) {
    errors.push('La quantité doit être supérieure ou égale à 1.');
  }

  if (!form.fullName.value.trim()) {
    errors.push('Le nom complet est requis.');
  }

  if (!form.consent.checked) {
    errors.push('Le consentement est obligatoire pour être recontacté.');
  }

  const captchaInput = form.querySelector('[name="h-captcha-response"]');
  const captchaToken = captchaInput?.value?.trim();
  if (!captchaToken) {
    errors.push('Merci de compléter le Captcha pour valider votre pré-inscription.');
  }

  return errors;
}

async function loadStats() {
  if (!state.eventId) return;
  const { data, error } = await supabase
    .from('pre_registrations')
    .select('status,qty')
    .eq('event_id', state.eventId);

  if (error) {
    console.error(error);
    return;
  }

  const stats = { pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0, total: 0 };
  data.forEach((row) => {
    const qty = Number(row.qty || 0);
    const status = row.status || 'pending';
    stats[status] = (stats[status] || 0) + qty;
    stats.total += qty;
  });
  state.stats = stats;
  if (state.event) {
    updateHero(state.event);
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  if (!state.event) return;

  const form = event.target;
  const feedback = document.querySelector('#form-feedback');
  feedback.innerHTML = '';

  const errors = validateForm();
  if (errors.length > 0) {
    const list = document.createElement('ul');
    errors.forEach((message) => {
      const item = document.createElement('li');
      item.textContent = message;
      list.appendChild(item);
    });
    feedback.className = 'alert danger';
    feedback.appendChild(list);
    return;
  }

  const { plan, transport, pickup, qty, addons, insurance, loyalty } = getFormState();
  const pricing = calculatePricing(state.event, plan, transport, addons, qty, insurance);
  const session = state.session;
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = 'Envoi en cours…';

  const payload = {
    event_id: state.event.id,
    user_id: session?.user?.id || null,
    email: session?.user?.email || '',
    full_name: form.fullName.value.trim(),
    plan,
    transport_key: plan === 'event_only' ? null : transport || null,
    pickup_key: pickup || null,
    qty,
    selected_addons: addons,
    loyalty_opt_in: loyalty,
    insurance_option: insurance,
    base_subtotal: pricing.subtotal,
    insurance_amount: pricing.insuranceAmount,
    estimated_total: pricing.total,
    status: 'pending'
  };

  const { data: inserted, error } = await supabase
    .from('pre_registrations')
    .insert(payload)
    .select()
    .single();

  submitButton.disabled = false;
  submitButton.textContent = 'Valider la pré-inscription';

  if (error) {
    console.error(error);
    feedback.className = 'alert danger';
    feedback.textContent = "Une erreur est survenue lors de l’enregistrement de votre pré-inscription.";
    return;
  }

  if (loyalty && state.profile && !state.profile.loyalty_opt_in && session?.user?.id) {
    await supabase
      .from('client_profiles')
      .update({ loyalty_opt_in: true })
      .eq('id', session.user.id);
    await ensureProfile(session);
  }

  feedback.className = 'alert success';
  if (inserted?.id) {
    feedback.innerHTML = `
      <strong>Pré-inscription enregistrée !</strong><br />Référence dossier : <code>${inserted.id}</code><br />Assurance sélectionnée : ${
        insurance === 'full' ? 'Totale 35%' : 'Partielle 25%'
      }. Retrouvable depuis votre espace client.`;
  } else {
    feedback.textContent =
      'Pré-inscription enregistrée ! Nous vous contactons par email dès que le minimum est atteint pour finaliser le paiement.';
  }
  if (window.hcaptcha) {
    window.hcaptcha.reset();
  }
  form.reset();
  enforcePlanAvailability(state.event);
  renderTransports(state.event);
  renderAddons(state.event);
  configurePickupSelect(state.event);
  if (state.profile?.loyalty_opt_in) {
    const loyaltyCheckbox = form.querySelector('#loyalty-optin');
    if (loyaltyCheckbox) loyaltyCheckbox.checked = true;
  }
  updateSummary();
  await loadStats();
}

async function loadEvent(attempt = 0) {
  if (!state.eventId) {
    state.error = 'Aucun identifiant évènement fourni.';
    state.loading = false;
    setFeedback(state.error);
    return;
  }

  state.loading = true;
  setFeedback('Chargement de la pré-inscription en cours…', 'warning');

  const { select, schema } = await getEventQueryParts({ includeRelations: true });
  let query = supabase.from('events').select(select).eq('id', state.eventId).limit(1);
  const { data, error } = await query.single();

  if (error) {
    console.error(error);
    if (attempt < 3 && handleEventQueryError(error)) {
      return loadEvent(attempt + 1);
    }
    state.error = "Impossible de récupérer l’évènement demandé.";
    state.loading = false;
    setFeedback(state.error);
    return;
  }

  if (!data) {
    state.error = "Évènement introuvable ou archivé.";
    state.loading = false;
    setFeedback(state.error);
    return;
  }

  state.schema = schema;
  state.event = normalizeEvent(data);
  state.loading = false;
  setFeedback('');
  updateHero(state.event);
  enforcePlanAvailability(state.event);
  renderTransports(state.event);
  renderAddons(state.event);
  configurePickupSelect(state.event);
  updateSummary();
  await loadStats();

  if (state.event.status === 'closed') {
    setFeedback('Les pré-inscriptions sont clôturées pour cet évènement.', 'warning');
    const submitButton = document.querySelector('#pre-registration-form button[type="submit"]');
    if (submitButton) submitButton.disabled = true;
  }
}

function setupAuthTabs() {
  const tabs = document.querySelectorAll('.auth-tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      if (state.session) return;
      tabs.forEach((other) => {
        other.classList.toggle('is-active', other === tab);
        other.setAttribute('aria-selected', other === tab ? 'true' : 'false');
      });
      toggleAccountView();
    });
  });
}

function setupFormInteractions() {
  const form = document.querySelector('#pre-registration-form');
  if (!form) return;
  form.addEventListener('change', updateSummary);
  form.addEventListener('input', updateSummary);
  form.addEventListener('submit', handleSubmit);

  const switchAccountBtn = document.querySelector('#switch-account');
  switchAccountBtn?.addEventListener('click', async () => {
    await supabase.auth.signOut();
  });

  document.querySelector('#auth-login-form')?.addEventListener('submit', handleLogin);
  document.querySelector('#auth-signup-form')?.addEventListener('submit', handleSignup);
}

async function bootstrapAuth() {
  const { data } = await supabase.auth.getSession();
  state.session = data.session;
  if (state.session) {
    await ensureProfile(state.session);
  } else {
    state.profile = null;
  }
  toggleAccountView();
}

function registerAuthListener() {
  supabase.auth.onAuthStateChange(async (_event, session) => {
    state.session = session;
    if (session) {
      await ensureProfile(session);
    } else {
      state.profile = null;
    }
    toggleAccountView();
  });
}

async function initialize() {
  const params = new URLSearchParams(window.location.search);
  const eventId = params.get('event') || params.get('eventId');
  state.eventId = eventId;
  setupAuthTabs();
  setupFormInteractions();
  await bootstrapAuth();
  registerAuthListener();
  await loadEvent();
}

initialize();
