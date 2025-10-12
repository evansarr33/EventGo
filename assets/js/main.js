import { events as fallbackEvents } from './data.js';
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
  selectedTab: 'plan',
  loading: true,
  error: null,
  usingSupabase: false,
  schema: null
};

const LOCAL_STORAGE_KEY = 'eventgo.preRegistrations.v1';

function loadLocalRegistrations() {
  try {
    const value = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    return value ? JSON.parse(value) : [];
  } catch (error) {
    console.warn('Local storage unavailable', error);
    return [];
  }
}

function saveRegistrationLocally(record) {
  const existing = loadLocalRegistrations();
  existing.push(record);
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(existing));
  } catch (error) {
    console.warn('Unable to persist registration locally', error);
  }
}

function getEventStats(event) {
  const stats = {
    pending: 0,
    invited_to_pay: 0,
    paid: 0,
    cancelled: 0,
    total: 0
  };

  if (event.stats) {
    stats.pending = Number(event.stats.pending || event.stats.pending_count || 0);
    stats.invited_to_pay = Number(
      event.stats.invited_to_pay || event.stats.invited || event.stats.invited_count || 0
    );
    stats.paid = Number(event.stats.paid || event.stats.paid_count || 0);
    stats.cancelled = Number(event.stats.cancelled || event.stats.cancelled_count || 0);
  }

  if (!state.usingSupabase) {
    const registrations = loadLocalRegistrations().filter((item) => item.eventId === event.id);
    registrations.forEach((registration) => {
      const status = registration.status || 'pending';
      const qty = Number(registration.qty || 0);
      if (!Number.isFinite(qty) || qty <= 0) return;
      stats[status] = (stats[status] || 0) + qty;
    });
  }

  stats.total = stats.pending + stats.invited_to_pay + stats.paid + stats.cancelled;
  return stats;
}

function formatDate(date) {
  if (!date) {
    return 'Dates à confirmer';
  }

  const iso = typeof date === 'string' ? (date.includes('T') ? date : `${date}T00:00`) : date.toISOString();
  return new Date(iso).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
}

function formatCurrency(value) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR'
  }).format(value);
}

function parseDateValue(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const iso = typeof value === 'string' ? (value.includes('T') ? value : `${value}T00:00`) : value;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeSupabaseEvent(raw, schema) {
  const transports = Array.isArray(raw.event_transports)
    ? raw.event_transports.map((item) => ({
        id: item.id,
        key: item.key || item.id,
        label: item.label,
        price: Number(item.price || 0)
      }))
    : [];

  const pickupPoints = Array.isArray(raw.pickup_points)
    ? raw.pickup_points.map((item) => ({
        id: item.id,
        key: item.key || item.id,
        label: item.label
      }))
    : [];

  const addons = Array.isArray(raw.event_addons)
    ? raw.event_addons.map((item) => ({
        id: item.id,
        key: item.key || item.id || item.label,
        label: item.label,
        price: Number(item.price || 0)
      }))
    : [];

  const dateColumn = schema?.useLegacyDate ? 'date' : 'start_date';
  const startDate = raw[dateColumn] || raw.start_date || raw.date || null;

  return {
    id: raw.id,
    title: raw.title,
    city: raw.city || '',
    date: startDate,
    category: raw.category || 'Autre',
    image: raw.image_url || raw.image || '',
    minToConfirm: Number(raw.min_to_confirm ?? raw.minToConfirm ?? 0),
    maxSeats: Number(raw.max_seats ?? raw.maxSeats ?? 0),
    basePrice: Number(raw.base_price ?? raw.basePrice ?? 0),
    description: raw.description || '',
    pickupPoints,
    transports,
    addons,
    stats: raw.stats || null,
    status: raw.status || 'draft'
  };
}

async function fetchEventsFromSupabase(attempt = 0) {
  const { select, orderColumn, schema } = await getEventQueryParts({ includeRelations: true });
  let query = supabase.from('events').select(select).in('status', ['published', 'confirmed']);
  if (orderColumn) {
    query = query.order(orderColumn, { ascending: true });
  }

  const { data, error } = await query;

  if (error) {
    console.error('Supabase events error', error);
    if (attempt < 3 && handleEventQueryError(error)) {
      return fetchEventsFromSupabase(attempt + 1);
    }
    throw error;
  }

  const normalized = Array.isArray(data) ? data.map((row) => normalizeSupabaseEvent(row, schema)) : [];
  const eventIds = normalized.map((event) => event.id).filter(Boolean);

  if (eventIds.length > 0) {
    const { data: statsData, error: statsError } = await supabase
      .from('pre_registrations')
      .select('event_id,status,qty')
      .in('event_id', eventIds);

    if (!statsError && Array.isArray(statsData)) {
      const statsByEvent = statsData.reduce((acc, row) => {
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

      normalized.forEach((event) => {
        if (statsByEvent[event.id]) {
          event.stats = statsByEvent[event.id];
        }
      });
    }
  }

  normalized.sort((a, b) => {
    const aDate = parseDateValue(a.date);
    const bDate = parseDateValue(b.date);
    if (!aDate && !bDate) return 0;
    if (!aDate) return 1;
    if (!bDate) return -1;
    return aDate.getTime() - bDate.getTime();
  });

  state.schema = schema;
  return normalized;
}

async function refreshSupabaseStats(eventId) {
  if (!state.usingSupabase || !eventId) return;

  const { data, error } = await supabase
    .from('pre_registrations')
    .select('status,qty')
    .eq('event_id', eventId);

  if (error) {
    console.error('Supabase stats error', error);
    return;
  }

  const stats = { pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0, total: 0 };
  data.forEach((row) => {
    const qty = Number(row.qty || 0);
    const status = row.status || 'pending';
    stats[status] = (stats[status] || 0) + qty;
    stats.total += qty;
  });

  const event = state.events.find((item) => item.id === eventId);
  if (event) {
    event.stats = stats;
    renderEvents();
  }
}

function calculatePricing(event, plan, transportKey, addonsKeys, qty) {
  const transport = event.transports.find((item) => item.key === transportKey);
  const addons = event.addons.filter((item) => addonsKeys.includes(item.key));

  let perPerson = 0;
  if (plan === 'event_only') perPerson += event.basePrice;
  if (plan === 'transport_only' && transport) perPerson += transport.price;
  if (plan === 'pack') {
    perPerson += event.basePrice;
    if (transport) perPerson += transport.price;
  }
  addons.forEach((addon) => {
    perPerson += addon.price;
  });

  const total = perPerson * qty;
  return { perPerson, total, addons, transport };
}

function renderEvents() {
  const grid = document.querySelector('#events-grid');
  if (!grid) return;

  grid.innerHTML = '';

  if (state.loading) {
    const loading = document.createElement('div');
    loading.className = 'alert warning';
    loading.textContent = 'Chargement des évènements…';
    grid.appendChild(loading);
    return;
  }

  if (state.error) {
    const warning = document.createElement('div');
    warning.className = 'alert warning';
    warning.textContent = state.error;
    grid.appendChild(warning);
  }

  const source = state.events.length > 0 ? state.events : fallbackEvents;

  const filtered = source.filter((event) => {
    const searchTerm = state.filters.search.trim().toLowerCase();
    const searchMatch =
      searchTerm.length === 0 ||
      event.title.toLowerCase().includes(searchTerm) ||
      event.city.toLowerCase().includes(searchTerm);

    const categoryMatch = state.filters.category === 'all' || event.category === state.filters.category;

    const transportMatch =
      state.filters.transport === 'all' ||
      event.transports.some((transport) => transport.key === state.filters.transport);

    const fromDate = state.filters.date ? parseDateValue(state.filters.date) : null;
    const eventDate = parseDateValue(event.date);
    const dateMatch = !fromDate || !eventDate || eventDate >= fromDate;

    return searchMatch && categoryMatch && transportMatch && dateMatch;
  });

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'alert warning';
    empty.textContent = "Aucun événement ne correspond à votre recherche pour le moment.";
    grid.appendChild(empty);
    return;
  }

  filtered.forEach((event) => {
    const stats = getEventStats(event);
    const totalRegistrations = stats.total;
    const numericMax = Number(event.maxSeats);
    const hasMaxSeats = Number.isFinite(numericMax) && numericMax > 0;
    const remaining = hasMaxSeats ? Math.max(numericMax - totalRegistrations, 0) : null;
    const minToConfirm = Number(event.minToConfirm || 0) || 1;
    const progress = Math.min(100, Math.round((totalRegistrations / minToConfirm) * 100));
    const image = event.image || 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1200&q=80';

    const card = document.createElement('article');
    card.className = 'event-card';
    card.innerHTML = `
      <img src="${image}" alt="${event.title}">
      <div class="event-body">
        <div class="badge">${event.category}</div>
        <h3>${event.title}</h3>
        <p>${event.description}</p>
        <div class="event-meta">
          <span>📍 ${event.city}</span>
          <span>📅 ${formatDate(event.date)}</span>
          <span>🎟️ Min ${event.minToConfirm} • Max ${hasMaxSeats ? numericMax : '—'}</span>
        </div>
        <div>
          <div class="event-meta" style="justify-content: space-between;">
            <span>${totalRegistrations} pré-inscrits</span>
            <span>${hasMaxSeats ? `${remaining} places restantes` : 'Places disponibles'}</span>
          </div>
          <div class="progress">
            <span style="width: ${progress}%"></span>
          </div>
        </div>
        <div class="event-footer">
          <span>À partir de ${formatCurrency(event.basePrice)}</span>
          <button class="button" data-action="pre-register" data-event="${event.id}">Pré-inscription</button>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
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

function showDialog(event) {
  state.selectedEvent = event;
  state.selectedTab = 'plan';
  const backdrop = document.querySelector('#dialog-backdrop');
  const title = document.querySelector('#dialog-title');
  const summaryTitle = document.querySelector('#summary-title');
  const qtyInput = document.querySelector('#qty');
  qtyInput.value = '1';

  title.textContent = event.title;
  summaryTitle.textContent = event.title;
  document.querySelector('#event-date').textContent = formatDate(event.date);
  document.querySelector('#event-city').textContent = event.city;
  document.querySelector('#event-description').textContent = event.description;

  renderTransports(event);
  renderAddons(event);
  updateSummary();

  backdrop.classList.add('active');
  backdrop.setAttribute('aria-hidden', 'false');
}

function hideDialog() {
  const backdrop = document.querySelector('#dialog-backdrop');
  backdrop.classList.remove('active');
  backdrop.setAttribute('aria-hidden', 'true');
  state.selectedEvent = null;
}

function renderTransports(event) {
  const container = document.querySelector('#transport-options');
  container.innerHTML = '';

  if (event.transports.length === 0) {
    container.innerHTML = '<p class="alert warning">Pas d’option transport proposée pour cet événement.</p>';
    return;
  }

  event.transports.forEach((transport, index) => {
    const id = `transport-${transport.key}`;
    const checked = index === 0 ? 'checked' : '';
    const label = document.createElement('label');
    label.innerHTML = `
      <span>${transport.label}</span>
      <span>${formatCurrency(transport.price)}</span>
      <input type="radio" name="transport" value="${transport.key}" ${checked}>
    `;
    container.appendChild(label);
  });
}

function renderAddons(event) {
  const container = document.querySelector('#addons-options');
  container.innerHTML = '';

  if (event.addons.length === 0) {
    container.innerHTML = '<p class="alert warning">Aucun surclassement disponible pour cet événement.</p>';
    return;
  }

  event.addons.forEach((addon) => {
    const id = `addon-${addon.key}`;
    const label = document.createElement('label');
    label.innerHTML = `
      <span>${addon.label}</span>
      <span>${formatCurrency(addon.price)}</span>
      <input type="checkbox" value="${addon.key}" name="addon">
    `;
    container.appendChild(label);
  });
}

function getFormState() {
  const form = document.querySelector('#pre-registration-form');
  const plan = form.plan.value;
  const transport = form.transport ? form.transport.value : '';
  const pickup = form.pickup.value;
  const qty = Number(form.qty.value || 1);
  const addons = Array.from(form.querySelectorAll('input[name="addon"]:checked')).map((input) => input.value);
  return { plan, transport, pickup, qty, addons };
}

function updateSummary() {
  if (!state.selectedEvent) return;
  const { plan, transport, qty, addons } = getFormState();
  const pricing = calculatePricing(state.selectedEvent, plan, transport, addons, qty);

  document.querySelector('#summary-plan').textContent =
    plan === 'event_only' ? 'Billet seul' : plan === 'transport_only' ? 'Transport seul' : 'Pack (Billet + Transport)';
  document.querySelector('#summary-qty').textContent = `${qty} participant(s)`;
  document.querySelector('#summary-transport').textContent = pricing.transport ? pricing.transport.label : '—';
  document.querySelector('#summary-addons').textContent =
    pricing.addons.length > 0 ? pricing.addons.map((addon) => addon.label).join(', ') : 'Aucun';
  document.querySelector('#summary-price').textContent = formatCurrency(pricing.perPerson);
  document.querySelector('#summary-total').textContent = formatCurrency(pricing.total);
}

function validateForm() {
  const form = document.querySelector('#pre-registration-form');
  const { plan, transport, qty } = getFormState();
  const errors = [];

  if (plan !== 'event_only' && !transport) {
    errors.push('Merci de sélectionner une option de transport.');
  }

  if (qty < 1) {
    errors.push('La quantité doit être supérieure ou égale à 1.');
  }

  if (!form.fullName.value.trim()) {
    errors.push('Le nom complet est requis.');
  }

  if (!form.email.value.trim()) {
    errors.push('L’email est requis.');
  }

  if (!form.consent.checked) {
    errors.push('Le consentement est obligatoire pour être recontacté.');
  }

  return errors;
}

async function handleSubmit(event) {
  event.preventDefault();
  if (!state.selectedEvent) return;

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

  const form = event.target;
  const captchaInput = form.querySelector('[name="h-captcha-response"]');
  const captchaToken = captchaInput?.value?.trim();

  if (!captchaToken) {
    feedback.className = 'alert danger';
    feedback.textContent = 'Merci de valider le Captcha avant de soumettre votre pré-inscription.';
    return;
  }
  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Envoi en cours…';
  }

  const { plan, transport, pickup, qty, addons } = getFormState();
  const pricing = calculatePricing(state.selectedEvent, plan, transport, addons, qty);

  const record = {
    id: crypto.randomUUID(),
    eventId: state.selectedEvent.id,
    createdAt: new Date().toISOString(),
    fullName: form.fullName.value.trim(),
    email: form.email.value.trim(),
    plan,
    transport,
    pickup,
    qty,
    addons,
    notes: form.notes.value.trim(),
    consent: true,
    estimatedTotal: pricing.total,
    captchaToken,
    status: 'pending'
  };

  try {
    if (state.usingSupabase) {
      const payload = {
        event_id: record.eventId,
        user_id: null,
        email: record.email,
        full_name: record.fullName,
        plan: record.plan,
        transport_key: record.plan === 'event_only' ? null : record.transport || null,
        pickup_key: record.pickup || null,
        qty: record.qty,
        selected_addons: record.addons,
        loyalty_opt_in: false,
        insurance_option: null,
        base_subtotal: pricing.perPerson * record.qty,
        insurance_amount: 0,
        estimated_total: record.estimatedTotal,
        status: 'pending'
      };

      const { error } = await supabase.from('pre_registrations').insert(payload);
      if (error) {
        throw error;
      }
    } else {
      saveRegistrationLocally(record);
    }

    feedback.className = 'alert success';
    feedback.textContent =
      'Pré-inscription enregistrée ! Nous vous recontactons dès que le minimum est atteint.';
    if (window.hcaptcha) {
      window.hcaptcha.reset();
    }
    form.reset();
    updateSummary();
    if (state.usingSupabase) {
      await refreshSupabaseStats(record.eventId);
    } else {
      renderEvents();
    }
  } catch (error) {
    console.error('Pre-registration error', error);
    feedback.className = 'alert danger';
    feedback.textContent =
      "Impossible d'enregistrer votre pré-inscription pour le moment. Merci de réessayer plus tard.";
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = 'Valider la pré-inscription';
    }
  }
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
  form.addEventListener('submit', handleSubmit);
}

function setupCards() {
  document.body.addEventListener('click', (event) => {
    const target = event.target;
    if (target.matches('button[data-action="pre-register"]')) {
      const eventId = target.getAttribute('data-event');
      const selected = state.events.find((item) => item.id === eventId);
      if (selected) {
        showDialog(selected);
        const pickupSelect = document.querySelector('#pickup');
        pickupSelect.innerHTML = selected.pickupPoints
          .map((point) => `<option value="${point.key}">${point.label}</option>`)
          .join('');
      }
    }
  });
}

async function loadEvents() {
  state.loading = true;
  state.error = null;
  renderEvents();

  try {
    const supabaseEvents = await fetchEventsFromSupabase();
    state.events = supabaseEvents;
    state.usingSupabase = true;
  } catch (error) {
    console.error('Unable to reach Supabase', error);
    state.events = [...fallbackEvents];
    state.usingSupabase = false;
    state.error =
      "Connexion à Supabase momentanément indisponible. Affichage des données de démonstration.";
  } finally {
    state.loading = false;
    renderEvents();
  }
}

async function hydrate() {
  setupFilters();
  setupDialog();
  setupCards();
  await loadEvents();
}

hydrate();
