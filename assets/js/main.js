import { events } from './data.js';

const state = {
  events: [...events],
  filters: {
    search: '',
    category: 'all',
    transport: 'all',
    date: ''
  },
  selectedEvent: null,
  selectedTab: 'plan'
};

const registrationsKey = 'eventgo.preRegistrations.v1';

function loadRegistrations() {
  try {
    const value = window.localStorage.getItem(registrationsKey);
    return value ? JSON.parse(value) : [];
  } catch (error) {
    console.warn('Local storage unavailable', error);
    return [];
  }
}

function getEventStats(event) {
  const baseline = event.stats
    ? {
        pending: event.stats.pending || 0,
        invited_to_pay: event.stats.invited || 0,
        paid: event.stats.paid || 0,
        cancelled: event.stats.cancelled || 0
      }
    : { pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0 };

  const registrations = loadRegistrations().filter((item) => item.eventId === event.id);
  const aggregated = registrations.reduce(
    (acc, registration) => {
      const status = registration.status || 'pending';
      acc[status] = (acc[status] || 0) + registration.qty;
      acc.total += registration.qty;
      return acc;
    },
    { total: 0, pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0 }
  );

  return {
    pending: baseline.pending + aggregated.pending,
    invited_to_pay: baseline.invited_to_pay + aggregated.invited_to_pay,
    paid: baseline.paid + aggregated.paid,
    cancelled: baseline.cancelled + aggregated.cancelled,
    total:
      baseline.pending +
      baseline.invited_to_pay +
      baseline.paid +
      baseline.cancelled +
      aggregated.total
  };
}

function saveRegistration(record) {
  const existing = loadRegistrations();
  existing.push(record);
  window.localStorage.setItem(registrationsKey, JSON.stringify(existing));
}

function formatDate(date) {
  return new Date(date + 'T00:00').toLocaleDateString('fr-FR', {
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
  grid.innerHTML = '';

  const filtered = state.events.filter((event) => {
    const searchMatch =
      state.filters.search.trim().length === 0 ||
      event.title.toLowerCase().includes(state.filters.search.toLowerCase()) ||
      event.city.toLowerCase().includes(state.filters.search.toLowerCase());

    const categoryMatch = state.filters.category === 'all' || event.category === state.filters.category;

    const transportMatch =
      state.filters.transport === 'all' ||
      event.transports.some((transport) => transport.key === state.filters.transport);

    const dateMatch =
      !state.filters.date ||
      new Date(event.date) >= new Date(state.filters.date);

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
    const remaining = Math.max(event.maxSeats - totalRegistrations, 0);
    const progress = Math.min(100, (totalRegistrations / event.minToConfirm) * 100);

    const card = document.createElement('article');
    card.className = 'event-card';
    card.innerHTML = `
      <img src="${event.image}" alt="${event.title}">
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

function handleSubmit(event) {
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
    saveRegistration(record);
    feedback.className = 'alert success';
    feedback.textContent = 'Pré-inscription enregistrée ! Nous vous recontactons dès que le minimum est atteint.';
    if (window.hcaptcha) {
      window.hcaptcha.reset();
    }
    form.reset();
    updateSummary();
  } catch (error) {
    feedback.className = 'alert danger';
    feedback.textContent = 'Impossible de sauvegarder la pré-inscription dans ce navigateur.';
    console.error(error);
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

function hydrate() {
  renderEvents();
  setupFilters();
  setupDialog();
  setupCards();
}

hydrate();
