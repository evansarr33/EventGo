import { supabase } from './supabaseClient.js';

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
  error: null
};

function formatDate(date) {
  if (!date) return '';
  return new Date(`${date}T00:00`).toLocaleDateString('fr-FR', {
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
  }).format(Number(value || 0));
}

function normalizeEvent(raw) {
  return {
    id: raw.id,
    title: raw.title,
    city: raw.city,
    date: raw.date,
    category: raw.category,
    image: raw.image_url,
    description: raw.description || 'Les détails de cet évènement seront précisés prochainement.',
    minToConfirm: raw.min_to_confirm,
    maxSeats: raw.max_seats,
    basePrice: Number(raw.base_price || 0),
    status: raw.status,
    transports: Array.isArray(raw.event_transports)
      ? raw.event_transports.map((item) => ({
          id: item.id,
          key: item.key,
          label: item.label,
          price: Number(item.price || 0)
        }))
      : [],
    pickupPoints: Array.isArray(raw.pickup_points)
      ? raw.pickup_points.map((item) => ({
          id: item.id,
          key: item.key,
          label: item.label
        }))
      : [],
    addons: Array.isArray(raw.event_addons)
      ? raw.event_addons.map((item) => ({
          id: item.id,
          key: item.key,
          label: item.label,
          price: Number(item.price || 0)
        }))
      : [],
    stats: {
      pending: 0,
      invited_to_pay: 0,
      paid: 0,
      cancelled: 0,
      total: 0
    }
  };
}

async function fetchEvents() {
  state.loading = true;
  state.error = null;
  renderEvents();

  const { data, error } = await supabase
    .from('events')
    .select(
      `id,title,city,date,category,image_url,description,min_to_confirm,max_seats,base_price,status,
       event_transports(id,key,label,price),
       pickup_points(id,key,label),
       event_addons(id,key,label,price)`
    )
    .in('status', ['published', 'confirmed'])
    .order('date', { ascending: true });

  if (error) {
    console.error(error);
    state.loading = false;
    state.error = "Impossible de récupérer les évènements sur Supabase.";
    renderEvents();
    return;
  }

  const normalized = Array.isArray(data) ? data.map(normalizeEvent) : [];
  const eventIds = normalized.map((event) => event.id);

  let statsByEvent = {};
  if (eventIds.length > 0) {
    const { data: statsData, error: statsError } = await supabase
      .from('pre_registrations')
      .select('event_id,status,qty')
      .in('event_id', eventIds);

    if (statsError) {
      console.error(statsError);
      state.error = "Impossible de calculer les statistiques des pré-inscriptions.";
    } else if (Array.isArray(statsData)) {
      statsByEvent = statsData.reduce((acc, row) => {
        const id = row.event_id;
        if (!acc[id]) {
          acc[id] = {
            pending: 0,
            invited_to_pay: 0,
            paid: 0,
            cancelled: 0,
            total: 0
          };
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
  renderEvents();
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
      state.filters.transport === 'all' ||
      event.transports.some((transport) => transport.key === state.filters.transport);

    const dateMatch = !state.filters.date || new Date(event.date) >= new Date(state.filters.date);

    return searchMatch && categoryMatch && transportMatch && dateMatch;
  });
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
    const progress = Math.min(100, Math.round((totalRegistrations / event.minToConfirm) * 100));

    const card = document.createElement('article');
    card.className = 'event-card';
    card.innerHTML = `
      <img src="${event.image || 'https://images.unsplash.com/photo-1489515217757-5fd1be406fef?auto=format&fit=crop&w=1200&q=80'}" alt="${event.title}">
      <div class="event-body">
        <div class="badge">${event.category}</div>
        <h3>${event.title}</h3>
        <p>${event.description}</p>
        <div class="event-meta">
          <span>📍 ${event.city}</span>
          <span>📅 ${formatDate(event.date)}</span>
          <span>🎟️ Min ${event.minToConfirm} • Max ${event.maxSeats}</span>
        </div>
        <div>
          <div class="event-meta" style="justify-content: space-between;">
            <span>${totalRegistrations} pré-inscrits</span>
            <span>${remaining} places restantes</span>
          </div>
          <div class="progress">
            <span style="width: ${progress}%"></span>
          </div>
        </div>
        <div class="event-footer">
          <span>À partir de ${formatCurrency(event.basePrice)}</span>
          <button class="button" data-action="pre-register" data-event="${event.id}" ${
            event.status === 'closed' ? 'disabled' : ''
          }>Pré-inscription</button>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
}

function renderTransports(event) {
  const container = document.querySelector('#transport-options');
  container.innerHTML = '';
  const radios = document.querySelectorAll('input[name="transport"]');
  radios.forEach((radio) => radio.remove());

  if (!event.transports || event.transports.length === 0) {
    container.innerHTML = '<p class="alert warning">Pas d’option transport proposée pour cet évènement.</p>';
    return;
  }

  event.transports.forEach((transport, index) => {
    const wrapper = document.createElement('label');
    wrapper.innerHTML = `
      <span>${transport.label}</span>
      <span>${formatCurrency(transport.price)}</span>
      <input type="radio" name="transport" value="${transport.key}" ${index === 0 ? 'checked' : ''}>
    `;
    container.appendChild(wrapper);
  });
}

function renderAddons(event) {
  const container = document.querySelector('#addons-options');
  container.innerHTML = '';

  if (!event.addons || event.addons.length === 0) {
    container.innerHTML = '<p class="alert warning">Aucun surclassement disponible pour cet évènement.</p>';
    return;
  }

  event.addons.forEach((addon) => {
    const wrapper = document.createElement('label');
    wrapper.innerHTML = `
      <span>${addon.label}</span>
      <span>${formatCurrency(addon.price)}</span>
      <input type="checkbox" value="${addon.key}" name="addon">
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

function getFormState() {
  const form = document.querySelector('#pre-registration-form');
  const plan = form.plan.value;
  const transportRadio = form.querySelector('input[name="transport"]:checked');
  const transport = transportRadio ? transportRadio.value : '';
  const pickup = form.pickup.value;
  const qty = Number(form.qty.value || 1);
  const addons = Array.from(form.querySelectorAll('input[name="addon"]:checked')).map((input) => input.value);
  return { plan, transport, pickup, qty, addons };
}

function updateSummary() {
  if (!state.selectedEvent) return;
  const { plan, transport, qty, addons } = getFormState();
  const pricing = calculatePricing(state.selectedEvent, plan, transport, addons, qty);

  document.querySelector('#summary-title').textContent = state.selectedEvent.title;
  document.querySelector('#summary-plan').textContent =
    plan === 'event_only' ? 'Billet seul' : plan === 'transport_only' ? 'Transport seul' : 'Pack (Billet + Transport)';
  document.querySelector('#summary-qty').textContent = `${qty} participant(s)`;
  document.querySelector('#summary-transport').textContent = pricing.transport ? pricing.transport.label : '—';
  document.querySelector('#summary-addons').textContent =
    pricing.addons.length > 0 ? pricing.addons.map((addon) => addon.label).join(', ') : 'Aucun';
  document.querySelector('#summary-price').textContent = formatCurrency(pricing.perPerson);
  document.querySelector('#summary-total').textContent = formatCurrency(pricing.total);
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
  document.querySelector('#event-date').textContent = formatDate(event.date);
  document.querySelector('#event-city').textContent = event.city;
  document.querySelector('#event-description').textContent = event.description;

  enforcePlanAvailability(event);
  renderTransports(event);
  renderAddons(event);
  configurePickupSelect(event);
  updateSummary();

  document.querySelector('#form-feedback').innerHTML = '';
  backdrop.classList.add('active');
  backdrop.setAttribute('aria-hidden', 'false');
}

function hideDialog() {
  const backdrop = document.querySelector('#dialog-backdrop');
  backdrop.classList.remove('active');
  backdrop.setAttribute('aria-hidden', 'true');
  state.selectedEvent = null;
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

  const { plan, transport, pickup, qty, addons } = getFormState();
  const pricing = calculatePricing(state.selectedEvent, plan, transport, addons, qty);
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = 'Envoi en cours…';

  const payload = {
    event_id: state.selectedEvent.id,
    email: form.email.value.trim(),
    full_name: form.fullName.value.trim(),
    plan,
    transport_key: plan === 'event_only' ? null : transport || null,
    pickup_key: pickup || null,
    qty,
    selected_addons: addons,
    estimated_total: pricing.total,
    status: 'pending'
  };

  const { error } = await supabase.from('pre_registrations').insert(payload);

  submitButton.disabled = false;
  submitButton.textContent = 'Valider la pré-inscription';

  if (error) {
    console.error(error);
    feedback.className = 'alert danger';
    feedback.textContent = "Une erreur est survenue lors de l’enregistrement de votre pré-inscription.";
    return;
  }

  feedback.className = 'alert success';
  feedback.textContent =
    'Pré-inscription enregistrée ! Nous vous contactons par email dès que le minimum est atteint pour finaliser le paiement.';
  if (window.hcaptcha) {
    window.hcaptcha.reset();
  }
  form.reset();
  enforcePlanAvailability(state.selectedEvent);
  renderTransports(state.selectedEvent);
  renderAddons(state.selectedEvent);
  configurePickupSelect(state.selectedEvent);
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
      }
    }
  });
}

async function initialize() {
  setupFilters();
  setupDialog();
  setupCards();
  await fetchEvents();
}

initialize();
