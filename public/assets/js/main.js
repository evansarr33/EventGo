import './site.js';
import { supabase, getEventQueryParts, handleEventQueryError } from './supabaseClient.js';

const state = {
  events: [],
  filters: {
    search: '',
    category: 'all',
    transport: 'all',
    date: ''
  },
  selectedEvent: null,
  loading: true,
  error: null,
  deepLinkId: null,
  session: null,
  profile: null,
  authReady: false,
  schema: null
};

function formatDate(date, options = {}) {
  if (!date) return '';
  const isoValue =
    typeof date === 'string'
      ? (date.includes('T') ? date : `${date}T00:00`)
      : date.toISOString();
  return new Date(isoValue).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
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
  const sameMonth = startDate.getMonth() === endDate.getMonth();
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const startOptions = { day: '2-digit', month: sameMonth ? undefined : 'short', year: sameYear ? undefined : 'numeric' };
  return `Du ${startDate.toLocaleDateString('fr-FR', startOptions)} au ${endDate.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })}`;
}

function supervisionLabel(mode) {
  if (mode === 'autonomie') return 'En autonomie';
  return 'Accompagné par EventGo';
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

function roundAmount(value) {
  const numeric = Number(value || 0);
  return Math.round((numeric + Number.EPSILON) * 100) / 100;
}

function slugify(text) {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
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
    options: [...nights, ...extras],
    stats: {
      pending: 0,
      invited_to_pay: 0,
      paid: 0,
      cancelled: 0,
      total: 0
    }
  };
}

function computeHeroStats(events) {
  if (events.length === 0) {
    document.querySelector('#stat-published').textContent = '0';
    document.querySelector('#stat-progress').textContent = '0%';
    document.querySelector('#stat-travellers').textContent = '0';
    return;
  }
  const published = events.filter((event) => ['published', 'confirmed'].includes(event.status)).length;
  const totalPending = events.reduce((acc, event) => acc + (event.stats?.total || 0), 0);
  const averageProgress = events.reduce((acc, event) => {
    if (!event.minToConfirm) return acc;
    const ratio = Math.min(1, (event.stats?.total || 0) / event.minToConfirm);
    return acc + ratio;
  }, 0);

  document.querySelector('#stat-published').textContent = String(published);
  document.querySelector('#stat-progress').textContent = `${Math.round((averageProgress / events.length) * 100)}%`;
  document.querySelector('#stat-travellers').textContent = String(totalPending);
}

async function fetchEvents(attempt = 0) {
  state.loading = true;
  state.error = null;
  renderEvents();

  const { select, orderColumn, schema } = await getEventQueryParts();
  let query = supabase.from('events').select(select).in('status', ['published', 'confirmed']);
  if (orderColumn) {
    query = query.order(orderColumn, { ascending: true });
  }
  const { data, error } = await query;

  if (error) {
    console.error(error);
    if (attempt < 3 && handleEventQueryError(error)) {
      return fetchEvents(attempt + 1);
    }
    state.loading = false;
    state.error = "Impossible de récupérer les évènements sur Supabase.";
    renderEvents();
    return;
  }

  state.schema = schema;

  const normalized = Array.isArray(data) ? data.map(normalizeEvent) : [];
  normalized.sort((a, b) => {
    const aDate = parseDateValue(a.startDate);
    const bDate = parseDateValue(b.startDate);
    const aTime = aDate ? aDate.getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = bDate ? bDate.getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });
  const eventIds = normalized.map((event) => event.id);

  let statsByEvent = {};
  if (eventIds.length > 0) {
    const { data: statsData, error: statsError } = await supabase
      .from('pre_registrations')
      .select('event_id,status,qty')
      .in('event_id', eventIds);

    if (!statsError && Array.isArray(statsData)) {
      statsByEvent = statsData.reduce((acc, row) => {
        const id = row.event_id;
        if (!acc[id]) {
          acc[id] = { pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0, total: 0 };
        }
        const qty = Number(row.qty || 0);
        const status = row.status || 'pending';
        acc[id][status] = (acc[id][status] || 0) + qty;
        acc[id].total += qty;
        return acc;
      }, {});
    }
  }

  state.events = normalized.map((event) => ({
    ...event,
    stats: statsByEvent[event.id]
      ? {
          ...statsByEvent[event.id],
          pending: statsByEvent[event.id].pending || 0,
          invited_to_pay: statsByEvent[event.id].invited_to_pay || 0,
          paid: statsByEvent[event.id].paid || 0,
          cancelled: statsByEvent[event.id].cancelled || 0
        }
      : event.stats
  }));

  state.loading = false;
  if (state.deepLinkId) {
    const targetEvent = state.events.find((event) => event.id === state.deepLinkId);
    if (targetEvent) {
      window.location.href = `/pre-inscription.html?event=${targetEvent.id}`;
    }
    state.deepLinkId = null;
  }
  renderEvents();
  computeHeroStats(state.events);
}

function filteredEvents() {
  return state.events.filter((event) => {
    const searchTerm = state.filters.search.trim().toLowerCase();
    const searchMatch =
      searchTerm.length === 0 ||
      event.title.toLowerCase().includes(searchTerm) ||
      event.city.toLowerCase().includes(searchTerm);

    const categoryMatch = state.filters.category === 'all' || event.category === state.filters.category;

    const transportMatch =
      state.filters.transport === 'all' || event.transports.some((transport) => transport.key === state.filters.transport);

    const filterDate = state.filters.date ? new Date(`${state.filters.date}T00:00`) : null;
    const eventStartDate = event.startDate ? new Date(`${event.startDate}T00:00`) : null;
    const dateMatch = !filterDate || !eventStartDate || eventStartDate >= filterDate;

    return searchMatch && categoryMatch && transportMatch && dateMatch;
  });
}

function createTimeline(event) {
  const nodes = [];
  if (event.itinerary && event.itinerary.length > 0) {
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
  if (event.addons.length > 0) {
    event.addons.forEach((addon) => {
      nodes.push({
        title: addon.label,
        caption: `${formatCurrency(addon.price)} · Add-on`
      });
    });
  }
  return nodes.slice(0, 4);
}

function renderEvents() {
  const grid = document.querySelector('#events-grid');
  grid.innerHTML = '';

  if (state.loading) {
    const loading = document.createElement('div');
    loading.className = 'alert warning';
    loading.textContent = 'Chargement des évènements en cours…';
    grid.appendChild(loading);
    return;
  }

  if (state.error) {
    const error = document.createElement('div');
    error.className = 'alert danger';
    error.textContent = state.error;
    grid.appendChild(error);
    return;
  }

  const events = filteredEvents();

  if (events.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'alert warning';
    empty.textContent = "Aucun évènement ne correspond à votre recherche pour le moment.";
    grid.appendChild(empty);
    return;
  }

  events.forEach((event) => {
    const totalRegistrations = event.stats.total || 0;
    const remaining = Math.max(event.maxSeats - totalRegistrations, 0);
    const progress = event.minToConfirm ? Math.min(100, Math.round((totalRegistrations / event.minToConfirm) * 100)) : 0;
    const timeline = createTimeline(event);

    const card = document.createElement('article');
    card.className = 'event-card';
    card.innerHTML = `
        <div class="event-card__media">
          <img src="${
            event.image || 'https://images.unsplash.com/photo-1489515217757-5fd1be406fef?auto=format&fit=crop&w=1200&q=80'
          }" alt="${event.title}" />
          <div class="event-card__labels">
            <span class="badge badge--category">${event.category}</span>
            <span class="badge ${event.status === 'confirmed' ? 'badge--status' : 'badge--warning'}">${event.status}</span>
            <span class="badge badge--organizer">${supervisionLabel(event.supervisionMode)}</span>
          </div>
        </div>
        <div class="event-card__body">
          <div class="event-card__header">
            <h3 class="event-card__title">${event.title}</h3>
            <div class="event-card__meta">
              <span>📍 ${event.city}</span>
              <span>🗓️ ${formatRange(event.startDate, event.endDate)}</span>
              <span>🏷️ ${event.organizerLabel}</span>
            </div>
          </div>
        <p class="event-card__description">${event.description}</p>
        ${
          timeline.length > 0
            ? `<div class="event-card__timeline">
                ${timeline
                  .map(
                    (item) => `
                      <div class="timeline-item">
                        <span class="timeline-item__marker"></span>
                        <div class="timeline-item__content">
                          <span class="timeline-item__title">${item.title}</span>
                          <span class="timeline-item__caption">${item.caption}</span>
                        </div>
                      </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }
        <div class="event-card__progress">
          <div class="event-card__progress-bar" style="width: ${progress}%"></div>
        </div>
        <div class="event-card__footer">
          <div class="event-card__pricing">
            <span class="event-card__price">À partir de ${formatCurrency(event.basePrice)}</span>
            <span class="event-card__quota">${totalRegistrations} pré-inscrits · ${remaining} places restantes</span>
          </div>
          <a class="button" href="/pre-inscription.html?event=${event.id}" ${
            event.status === 'closed' ? 'aria-disabled="true" tabindex="-1"' : ''
          } style="text-decoration:none; display:inline-flex; align-items:center; justify-content:center;">
            Pré-inscription
          </a>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
}

function renderTransports(event) {
  const container = document.querySelector('#transport-options');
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

function getFormState() {
  const form = document.querySelector('#pre-registration-form');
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

function updateSummary() {
  if (!state.selectedEvent) return;
  const { plan, transport, qty, addons, insurance } = getFormState();
  const pricing = calculatePricing(state.selectedEvent, plan, transport, addons, qty, insurance);

  document.querySelector('#summary-title').textContent = state.selectedEvent.title;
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

function toggleDialogAuth() {
  const authStep = document.querySelector('#auth-step');
  const preStep = document.querySelector('#pre-registration-step');
  const summaryCard = document.querySelector('.summary-card');
  if (!authStep || !preStep) return;

  if (!state.session) {
    authStep.hidden = false;
    preStep.hidden = true;
    summaryCard?.classList.add('summary-card--muted');
  } else {
    authStep.hidden = true;
    preStep.hidden = false;
    summaryCard?.classList.remove('summary-card--muted');
  }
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

async function handleLogin(event) {
  event.preventDefault();
  const form = event.target;
  const feedback = document.querySelector('#auth-feedback');
  feedback.className = '';
  feedback.textContent = '';

  const email = form.email.value.trim();
  const password = form.password.value;

  if (!email || !password) {
    feedback.className = 'alert danger';
    feedback.textContent = 'Email et mot de passe requis.';
    return;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    feedback.className = 'alert danger';
    feedback.textContent = "Identifiants invalides ou compte inexistant.";
    return;
  }

  state.session = data.session;
  await ensureProfile(data.session);
  feedback.className = 'alert success';
  feedback.textContent = 'Connexion réussie. Vous pouvez finaliser votre pré-inscription.';
  toggleDialogAuth();
  updateSummary();
}

async function handleSignup(event) {
  event.preventDefault();
  const form = event.target;
  const feedback = document.querySelector('#auth-feedback');
  feedback.className = '';
  feedback.textContent = '';

  const fullName = form.fullName.value.trim();
  const email = form.email.value.trim();
  const password = form.password.value;

  if (!fullName || !email || !password) {
    feedback.className = 'alert danger';
    feedback.textContent = 'Merci de remplir tous les champs pour créer votre compte.';
    return;
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } }
  });

  if (error) {
    feedback.className = 'alert danger';
    feedback.textContent = error.message || 'Impossible de créer le compte pour le moment.';
    return;
  }

  if (!data.session) {
    feedback.className = 'alert warning';
    feedback.textContent = 'Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse avant de poursuivre.';
    return;
  }

  state.session = data.session;
  await ensureProfile(data.session, { full_name: fullName });
  feedback.className = 'alert success';
  feedback.textContent = 'Compte créé et connecté. Vous pouvez sélectionner vos options.';
  toggleDialogAuth();
  updateSummary();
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

function showDialog(event) {
  state.selectedEvent = event;
  const backdrop = document.querySelector('#dialog-backdrop');
  const form = document.querySelector('#pre-registration-form');
  form.reset();

  document.querySelector('#dialog-title').textContent = `Pré-inscription — ${event.title}`;
  document.querySelector('#dialog-status').textContent = `${event.city} · ${event.category} · ${supervisionLabel(
    event.supervisionMode
  )}`;
  document.querySelector('#dialog-dates').textContent = `${formatRange(event.startDate, event.endDate)} · Min ${event.minToConfirm} / Max ${event.maxSeats}`;

  enforcePlanAvailability(event);
  renderTransports(event);
  renderAddons(event);
  configurePickupSelect(event);
  toggleDialogAuth();
  updateAccountIndicator();
  const loyaltyCheckbox = form.querySelector('#loyalty-optin');
  if (loyaltyCheckbox) {
    loyaltyCheckbox.checked = Boolean(state.profile?.loyalty_opt_in);
  }
  updateSummary();

  document.querySelector('#form-feedback').innerHTML = '';
  backdrop.setAttribute('aria-hidden', 'false');
}

function hideDialog() {
  const backdrop = document.querySelector('#dialog-backdrop');
  backdrop.setAttribute('aria-hidden', 'true');
  state.selectedEvent = null;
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

async function refreshEventStats(eventId) {
  const event = state.events.find((item) => item.id === eventId);
  if (!event) return;

  const { data, error } = await supabase
    .from('pre_registrations')
    .select('status,qty')
    .eq('event_id', eventId);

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
  event.stats = stats;
  renderEvents();
  computeHeroStats(state.events);
}

async function handleSubmit(event) {
  event.preventDefault();
  if (!state.selectedEvent) return;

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
  const pricing = calculatePricing(state.selectedEvent, plan, transport, addons, qty, insurance);
  const session = state.session;
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = 'Envoi en cours…';

  const payload = {
    event_id: state.selectedEvent.id,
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
    const reference = inserted.id;
    feedback.innerHTML =
      `<strong>Pré-inscription enregistrée !</strong><br />Référence dossier : <code>${reference}</code><br />Assurance sélectionnée : ${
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
  enforcePlanAvailability(state.selectedEvent);
  renderTransports(state.selectedEvent);
  renderAddons(state.selectedEvent);
  configurePickupSelect(state.selectedEvent);
  if (state.profile?.loyalty_opt_in) {
    const loyaltyCheckbox = form.querySelector('#loyalty-optin');
    if (loyaltyCheckbox) loyaltyCheckbox.checked = true;
  }
  updateSummary();
  await refreshEventStats(state.selectedEvent.id);
}

function setupFilters() {
  const searchInput = document.querySelector('#search');
  const categorySelect = document.querySelector('#category');
  const transportSelect = document.querySelector('#transport');
  const dateInput = document.querySelector('#from-date');

  searchInput?.addEventListener('input', (event) => {
    state.filters.search = event.target.value;
    renderEvents();
  });

  categorySelect?.addEventListener('change', (event) => {
    state.filters.category = event.target.value;
    renderEvents();
  });

  transportSelect?.addEventListener('change', (event) => {
    state.filters.transport = event.target.value;
    renderEvents();
  });

  dateInput?.addEventListener('change', (event) => {
    state.filters.date = event.target.value;
    renderEvents();
  });
}

function setupDialog() {
  const backdrop = document.querySelector('#dialog-backdrop');
  const closeButtons = backdrop.querySelectorAll('[data-close-dialog]');
  closeButtons.forEach((button) => button.addEventListener('click', hideDialog));

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      hideDialog();
    }
  });

  const form = document.querySelector('#pre-registration-form');
  form.addEventListener('change', updateSummary);
  form.addEventListener('input', updateSummary);
  form.addEventListener('submit', handleSubmit);

  const loginForm = document.querySelector('#auth-login-form');
  const signupForm = document.querySelector('#auth-signup-form');
  loginForm?.addEventListener('submit', handleLogin);
  signupForm?.addEventListener('submit', handleSignup);

  const switchAccountBtn = document.querySelector('#switch-account');
  switchAccountBtn?.addEventListener('click', async () => {
    await supabase.auth.signOut();
  });
}

function setupCards() {
  document.body.addEventListener('click', (event) => {
    const target = event.target;
    if (target.matches('button[data-action="pre-register"]')) {
      const eventId = target.getAttribute('data-event');
      const selected = state.events.find((item) => item.id === eventId);
      if (selected) {
        showDialog(selected);
      }
    }
  });
}

async function bootstrapAuth() {
  const { data } = await supabase.auth.getSession();
  state.session = data.session;
  state.authReady = true;
  if (state.session) {
    await ensureProfile(state.session);
  } else {
    state.profile = null;
    updateAccountIndicator();
  }
  toggleDialogAuth();
}

function registerAuthListener() {
  supabase.auth.onAuthStateChange(async (_event, session) => {
    state.session = session;
    if (session) {
      await ensureProfile(session);
    } else {
      state.profile = null;
      updateAccountIndicator();
    }
    toggleDialogAuth();
    updateSummary();
  });
}

async function initialize() {
  setupFilters();
  const params = new URLSearchParams(window.location.search);
  const deepLinkId = params.get('eventId');
  if (deepLinkId) {
    state.deepLinkId = deepLinkId;
  }
  await fetchEvents();
}

initialize();
