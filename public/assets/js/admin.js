import { supabase, getEventQueryParts, getEventSchema, handleEventQueryError } from './supabaseClient.js';
import { defaultSettings } from './settings.js';

const TAB_TITLES = {
  dashboard: 'Accueil & KPIs',
  events: 'Annonces & programmes',
  projects: 'Consultation projets',
  clients: 'Clients & fidélité',
  dossiers: 'Traitement des dossiers',
  support: 'Messagerie & chat',
  settings: 'Paramètres'
};

const statusLabels = {
  draft: { label: 'Brouillon', className: 'draft' },
  published: { label: 'Publié', className: 'published' },
  confirmed: { label: 'Confirmé', className: 'confirmed' },
  closed: { label: 'Clôturé', className: 'closed' }
};

const registrationStatusLabels = {
  pending: 'En attente',
  approved: 'Validé',
  awaiting_payment: 'Attente paiement',
  invited_to_pay: 'Invitation envoyée',
  paid: 'Payé',
  needs_documents: 'Pièces manquantes',
  cancelled: 'Annulé'
};

const REGISTRATION_STATUS_ORDER = [
  'pending',
  'approved',
  'awaiting_payment',
  'invited_to_pay',
  'paid',
  'needs_documents',
  'cancelled'
];

const supportStatusLabels = {
  open: 'Ouvert',
  waiting: 'En attente',
  closed: 'Clos'
};

const state = {
  session: null,
  events: [],
  registrations: [],
  clients: [],
  activeTab: 'dashboard',
  editingEventId: null,
  formCollections: {
    transports: [],
    pickups: [],
    nights: [],
    addons: []
  },
  schema: null,
  supportThreads: [],
  supportMessages: {},
  activeThreadId: null,
  activeRegistrationId: null,
  filteredPendingOnly: false,
  notes: '',
  todos: [],
  focusProjectId: null
};

const urlParams = new URLSearchParams(window.location.search);
const projectFromQuery = urlParams.get('project');
if (projectFromQuery) {
  document.body.dataset.projectOnly = 'true';
  state.focusProjectId = projectFromQuery;
  state.activeTab = 'projects';
}

const LOCAL_STORAGE_KEYS = {
  notes: 'eventgo_admin_notes',
  todos: 'eventgo_admin_todos'
};

function formatCurrency(value) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));
}

function formatDate(date, options = {}) {
  if (!date) return '';
  const isoValue = typeof date === 'string' && date.includes('T') ? date : `${date}T00:00`;
  return new Date(isoValue).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...options
  });
}

function normalizeDateValue(value) {
  if (!value) return null;
  const isoString = value.toString();
  if (isoString.includes('T')) {
    return isoString.split('T')[0];
  }
  return isoString;
}

function formatRange(start, end) {
  if (!start) return '';
  if (!end || end === start) {
    return formatDate(start, { weekday: 'long' });
  }
  return `Du ${formatDate(start)} au ${formatDate(end)}`;
}

function planLabel(plan) {
  switch (plan) {
    case 'event_only':
      return 'Billet seul';
    case 'transport_only':
      return 'Transport seul';
    case 'pack':
      return 'Pack (Billet + Transport)';
    default:
      return plan || '—';
  }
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
    date,
    enabled: true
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

  let startDate = raw.start_date || raw.date || null;
  let endDate = raw.end_date || startDate;
  if (!endDate && nights.length > 0) {
    const sortedNights = nights
      .map((night) => night.date)
      .filter(Boolean)
      .sort();
    const latestNight = sortedNights[sortedNights.length - 1];
    if (latestNight) {
      const end = new Date(`${latestNight}T00:00`);
      end.setDate(end.getDate() + 1);
      endDate = end.toISOString().slice(0, 10);
    }
    if (!startDate && sortedNights.length > 0) {
      startDate = sortedNights[0];
    }
  }

  return {
    id: raw.id,
    title: raw.title,
    city: raw.city,
    startDate,
    endDate,
    category: raw.category,
    imageUrl: raw.image_url,
    description: raw.description || '',
    minToConfirm: Number(raw.min_to_confirm || 0),
    maxSeats: Number(raw.max_seats || 0),
    basePrice: Number(raw.base_price || 0),
    status: raw.status,
    supervisionMode: raw.supervision_mode || 'accompagne',
    organizerLabel: raw.organizer_label || 'EventGo',
    transports,
    pickupPoints,
    nights,
    addons: extras,
    options: [...nights, ...extras]
  };
}

function normalizeRegistration(raw) {
  return {
    id: raw.id,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    eventId: raw.event_id,
    email: raw.email,
    fullName: raw.full_name,
    plan: raw.plan,
    transportKey: raw.transport_key,
    pickupKey: raw.pickup_key,
    qty: Number(raw.qty || 0),
    selectedAddons: Array.isArray(raw.selected_addons) ? raw.selected_addons : [],
    estimatedTotal: Number(raw.estimated_total || 0),
    insuranceOption: raw.insurance_option || 'partial',
    insuranceAmount: Number(raw.insurance_amount || 0),
    loyaltyOptIn: Boolean(raw.loyalty_opt_in),
    status: raw.status,
    paymentIntentId: raw.payment_intent_id || null
  };
}

function computeRegistrationStats(eventId) {
  const registrations = state.registrations.filter((registration) => registration.eventId === eventId);
  return registrations.reduce(
    (acc, registration) => {
      const status = registration.status || 'pending';
      const qty = Number(registration.qty || 0);
      acc.total += qty;
      acc[status] = (acc[status] || 0) + qty;
      return acc;
    },
    {
      total: 0,
      pending: 0,
      approved: 0,
      awaiting_payment: 0,
      invited_to_pay: 0,
      paid: 0,
      needs_documents: 0,
      cancelled: 0
    }
  );
}

function computeFinancialStats(eventId) {
  const registrations = state.registrations.filter((registration) => registration.eventId === eventId);
  return registrations.reduce(
    (acc, registration) => {
      const status = registration.status || 'pending';
      const amount = Number(registration.estimatedTotal || 0);
      acc.total += amount;
      if (acc[status] !== undefined) {
        acc[status] += amount;
      }
      return acc;
    },
    {
      total: 0,
      pending: 0,
      approved: 0,
      awaiting_payment: 0,
      invited_to_pay: 0,
      paid: 0,
      needs_documents: 0,
      cancelled: 0
    }
  );
}

function capitalizeMonthLabel(label) {
  if (!label) return label;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function computeFinancialForecast() {
  const now = new Date();
  const windowStart = new Date(now);
  windowStart.setMonth(windowStart.getMonth() - 1);
  const horizon = new Date(now);
  horizon.setFullYear(horizon.getFullYear() + 1);

  const summary = {
    pipeline: 0,
    secured: 0,
    threshold: 0,
    max: 0,
    gap: 0,
    pending: 0,
    invited: 0
  };

  const perEvent = [];
  const monthly = new Map();

  state.events.forEach((event) => {
    if (!['published', 'confirmed'].includes(event.status)) return;

    const startDateValue = event.startDate || null;
    const startDate = startDateValue ? new Date(`${startDateValue}T00:00`) : null;
    if (startDate) {
      if (startDate < windowStart || startDate > horizon) return;
    }

    const revenue = computeFinancialStats(event.id);
    const thresholdRevenue = Number(event.minToConfirm || 0) * Number(event.basePrice || 0);
    const maxRevenue = Number(event.maxSeats || 0) * Number(event.basePrice || 0);
    const gapToThreshold = thresholdRevenue > revenue.total ? thresholdRevenue - revenue.total : 0;
    const coverage = thresholdRevenue > 0 ? Math.min(100, Math.round((revenue.total / thresholdRevenue) * 100)) : 0;

    summary.pipeline += revenue.total;
    summary.secured += revenue.paid;
    summary.threshold += thresholdRevenue;
    summary.max += maxRevenue;
    summary.gap += gapToThreshold;
    summary.pending += revenue.pending + revenue.approved + revenue.needs_documents;
    summary.invited += revenue.invited_to_pay + revenue.awaiting_payment;

    const monthKey = startDate
      ? `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}`
      : '9999-00';
    const monthLabel = startDate
      ? startDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
      : 'Date à confirmer';

    const monthEntry = monthly.get(monthKey) || { label: monthLabel, pipeline: 0, secured: 0 };
    monthEntry.pipeline += revenue.total;
    monthEntry.secured += revenue.paid;
    monthly.set(monthKey, monthEntry);

    perEvent.push({
      id: event.id,
      title: event.title,
      status: event.status,
      category: event.category,
      city: event.city,
      startDate: startDateValue,
      endDate: event.endDate,
      pipeline: revenue.total,
      secured: revenue.paid,
      thresholdRevenue,
      maxRevenue,
      gapToThreshold,
      coverage
    });
  });

  perEvent.sort((a, b) => {
    const dateA = a.startDate ? new Date(`${a.startDate}T00:00`).getTime() : Number.MAX_SAFE_INTEGER;
    const dateB = b.startDate ? new Date(`${b.startDate}T00:00`).getTime() : Number.MAX_SAFE_INTEGER;
    if (dateA === dateB) {
      return a.title.localeCompare(b.title);
    }
    return dateA - dateB;
  });

  const monthlyList = Array.from(monthly.entries())
    .sort(([keyA], [keyB]) => keyA.localeCompare(keyB))
    .map(([, value]) => ({
      label: capitalizeMonthLabel(value.label),
      pipeline: value.pipeline,
      secured: value.secured
    }));

  return { summary, perEvent, monthly: monthlyList };
}

function summarizeAddons(event, keys) {
  if (!keys?.length) return '—';
  const options = event ? event.options : [];
  const resolved = keys
    .map((key) => options.find((option) => option.key === key) || { label: key, type: 'addon' })
    .filter(Boolean);
  const nights = resolved.filter((item) => item.type === 'night');
  const extras = resolved.filter((item) => item.type !== 'night');
  const parts = [];
  if (nights.length) parts.push(`${nights.length} nuitée(s)`);
  if (extras.length) parts.push(extras.map((item) => item.label).join(', '));
  return parts.join(' + ');
}

function hydrateLocalState() {
  try {
    const storedNotes = localStorage.getItem(LOCAL_STORAGE_KEYS.notes);
    if (typeof storedNotes === 'string') {
      state.notes = storedNotes;
    }
  } catch (error) {
    console.warn('Impossible de charger les notes locales', error);
  }

  try {
    const storedTodos = localStorage.getItem(LOCAL_STORAGE_KEYS.todos);
    if (storedTodos) {
      const parsed = JSON.parse(storedTodos);
      if (Array.isArray(parsed)) {
        state.todos = parsed
          .filter((item) => item && typeof item.id === 'string' && typeof item.label === 'string')
          .map((item) => ({ id: item.id, label: item.label, done: Boolean(item.done) }));
      }
    }
  } catch (error) {
    console.warn('Impossible de charger les tâches locales', error);
  }
}

function persistNotes() {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEYS.notes, state.notes || '');
  } catch (error) {
    console.warn('Sauvegarde des notes impossible', error);
  }
}

function persistTodos() {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEYS.todos, JSON.stringify(state.todos));
  } catch (error) {
    console.warn('Sauvegarde des tâches impossible', error);
  }
}

function renderNotes() {
  const textarea = document.querySelector('#ops-notes');
  if (!textarea) return;
  textarea.value = state.notes || '';
}

function renderTodos() {
  const list = document.querySelector('#ops-todos');
  const empty = document.querySelector('#ops-todos-empty');
  if (!list || !empty) return;

  list.innerHTML = '';
  if (!state.todos.length) {
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  state.todos.forEach((todo) => {
    const item = document.createElement('li');
    item.className = 'todo-item';
    if (todo.done) item.classList.add('is-completed');
    item.dataset.todo = todo.id;
    item.innerHTML = `
      <span>${todo.label}</span>
      <div class="todo-item__actions">
        <button type="button" data-todo-action="toggle" data-id="${todo.id}">${todo.done ? 'Réactiver' : 'Terminer'}</button>
        <button type="button" data-todo-action="remove" data-id="${todo.id}">Supprimer</button>
      </div>
    `;
    list.appendChild(item);
  });
}

function computeAutoTasks() {
  const tasks = [];

  state.events.forEach((event) => {
    const stats = computeRegistrationStats(event.id);
    const remainingToMin = Math.max(event.minToConfirm - stats.total, 0);
    const progress = event.minToConfirm > 0 ? Math.round((stats.total / event.minToConfirm) * 100) : 0;

    if (event.status === 'published' && event.minToConfirm > 0 && progress < 60) {
      tasks.push(`Relancer ${event.title} : ${progress}% du seuil atteint (${remainingToMin} places à confirmer).`);
    }

    if (event.maxSeats && event.maxSeats - stats.total <= 5) {
      tasks.push(`Capacité quasi atteinte sur ${event.title} (${event.maxSeats - stats.total} places restantes).`);
    }
  });

  const pending = state.registrations.filter((registration) => registration.status === 'pending');
  if (pending.length) {
    tasks.push(`${pending.length} dossier(s) en attente de validation.`);
  }

  const waitingDocs = state.registrations.filter((registration) => registration.status === 'needs_documents');
  if (waitingDocs.length) {
    tasks.push(`${waitingDocs.length} dossier(s) nécessitent des pièces complémentaires.`);
  }

  const awaitingPayment = state.registrations.filter((registration) => registration.status === 'awaiting_payment');
  if (awaitingPayment.length) {
    tasks.push(`${awaitingPayment.length} groupe(s) en attente de paiement.`);
  }

  const openThreads = state.supportThreads.filter((thread) => thread.status !== 'closed');
  if (openThreads.length) {
    tasks.push(`${openThreads.length} conversation(s) clients à traiter.`);
  }

  return tasks;
}

function renderAutoTasks() {
  const list = document.querySelector('#auto-task-list');
  if (!list) return;
  list.innerHTML = '';
  const tasks = computeAutoTasks();

  if (!tasks.length) {
    const empty = document.createElement('li');
    empty.className = 'todo-empty';
    empty.textContent = 'Aucune alerte prioritaire pour le moment.';
    list.appendChild(empty);
    return;
  }

  tasks.forEach((task) => {
    const item = document.createElement('li');
    item.textContent = task;
    list.appendChild(item);
  });
}

function setupNotesAndTodos() {
  const notesInput = document.querySelector('#ops-notes');
  const addButton = document.querySelector('#add-todo-btn');
  const form = document.querySelector('#todo-form');
  const todoInput = form?.querySelector('input[name="todo"]');

  if (notesInput) {
    notesInput.value = state.notes || '';
    notesInput.addEventListener('input', (event) => {
      state.notes = event.target.value;
      persistNotes();
    });
  }

  if (addButton && form && todoInput) {
    addButton.addEventListener('click', () => {
      form.hidden = false;
      todoInput.focus();
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = todoInput.value.trim();
      if (!value) return;
      const todo = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        label: value,
        done: false
      };
      state.todos.push(todo);
      persistTodos();
      renderTodos();
      form.reset();
      form.hidden = true;
    });
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-todo-action]');
    if (!button) return;
    const id = button.getAttribute('data-id');
    if (!id) return;

    if (button.dataset.todoAction === 'toggle') {
      const todo = state.todos.find((item) => item.id === id);
      if (todo) {
        todo.done = !todo.done;
        persistTodos();
        renderTodos();
      }
    } else if (button.dataset.todoAction === 'remove') {
      state.todos = state.todos.filter((item) => item.id !== id);
      persistTodos();
      renderTodos();
    }
  });

  renderTodos();
}

function updateDashboardMetrics() {
  const metricActive = document.querySelector('#metric-active-events');
  const metricAvgFill = document.querySelector('#metric-avg-fill');
  const metricLoyalty = document.querySelector('#metric-loyalty-clients');
  const metricAccompagne = document.querySelector('#metric-accompagne');

  const activeEvents = state.events.filter((event) => ['published', 'confirmed'].includes(event.status));
  const activeCount = activeEvents.length;

  const averageFill = activeEvents.reduce((acc, event) => {
    const stats = computeRegistrationStats(event.id);
    const capacity = Number(event.maxSeats || 0);
    if (!capacity) return acc;
    const ratio = Math.min(1, stats.total / capacity);
    return acc + ratio;
  }, 0);
  const fillPercent = activeCount ? Math.round((averageFill / activeCount) * 100) : 0;

  const loyaltyClients = state.clients.filter((client) => client.loyalty_opt_in).length;
  const totalEvents = state.events.length;
  const accompaniedEvents = state.events.filter((event) => event.supervisionMode === 'accompagne').length;

  if (metricActive) {
    metricActive.textContent = activeCount.toLocaleString('fr-FR');
  }
  if (metricAvgFill) {
    metricAvgFill.textContent = `${fillPercent}%`;
  }
  if (metricLoyalty) {
    metricLoyalty.textContent = loyaltyClients.toLocaleString('fr-FR');
  }
  if (metricAccompagne) {
    metricAccompagne.textContent = totalEvents
      ? `${accompaniedEvents}/${totalEvents}`
      : '0';
  }
}

function renderDashboard() {
  const tbody = document.querySelector('#dashboard-events');
  tbody.innerHTML = '';

  updateDashboardMetrics();
  renderFinancialForecast();
  renderAutoTasks();

  if (state.events.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 9;
    cell.textContent = 'Aucun évènement enregistré pour le moment.';
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  state.events.forEach((event) => {
    const stats = computeRegistrationStats(event.id);
    const status = statusLabels[event.status] || { label: event.status, className: 'published' };
    const progress = event.minToConfirm > 0 ? Math.min(100, Math.round((stats.total / event.minToConfirm) * 100)) : 0;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${event.title}</strong><br><small>${formatRange(event.startDate, event.endDate)}</small></td>
      <td>${event.category}</td>
      <td>${formatDate(event.startDate)}</td>
      <td>${event.minToConfirm}</td>
      <td>${event.maxSeats}</td>
      <td>${stats.total}</td>
      <td>${progress}%</td>
      <td><span class="badge-chip">${status.label}</span></td>
      <td>
        <button class="button ghost" data-action="confirm-threshold" data-event="${event.id}" ${
          event.status !== 'published' ? 'disabled' : ''
        }>Confirmer</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function renderFinancialForecast() {
  const card = document.querySelector('#financial-forecast');
  if (!card) return;

  const { summary, perEvent, monthly } = computeFinancialForecast();

  const pipelineEl = document.querySelector('#forecast-pipeline');
  if (pipelineEl) {
    pipelineEl.textContent = formatCurrency(summary.pipeline);
  }

  const breakdownEl = document.querySelector('#forecast-breakdown');
  if (breakdownEl) {
    if (!summary.pipeline) {
      breakdownEl.textContent = 'Aucune donnée de prévision disponible.';
    } else {
      const parts = [];
      if (summary.invited) {
        parts.push(`Invités : ${formatCurrency(summary.invited)}`);
      }
      if (summary.pending) {
        parts.push(`En cours : ${formatCurrency(summary.pending)}`);
      }
      breakdownEl.textContent = parts.length
        ? parts.join(' · ')
        : 'Pipeline composé des pré-inscriptions actives.';
    }
  }

  const securedEl = document.querySelector('#forecast-secured');
  if (securedEl) {
    securedEl.textContent = formatCurrency(summary.secured);
  }

  const gapEl = document.querySelector('#forecast-gap');
  if (gapEl) {
    gapEl.textContent = formatCurrency(summary.gap);
  }

  const coverageCaption = document.querySelector('#forecast-coverage');
  if (coverageCaption) {
    const coverage = summary.threshold > 0 ? Math.round((summary.pipeline / summary.threshold) * 100) : 0;
    coverageCaption.textContent = `Couverture globale : ${coverage}%`;
  }

  const monthlyContainer = document.querySelector('#forecast-monthly');
  if (monthlyContainer) {
    monthlyContainer.innerHTML = '';
    if (monthly.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'metric-caption';
      empty.textContent = 'Aucune projection disponible pour les 12 prochains mois.';
      monthlyContainer.appendChild(empty);
    } else {
      monthly.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'forecast-month';
        row.innerHTML = `
          <div>
            <strong>${entry.label}</strong>
            <span class="metric-caption">Sécurisé : ${formatCurrency(entry.secured)}</span>
          </div>
          <div class="forecast-month__value">${formatCurrency(entry.pipeline)}</div>
        `;
        monthlyContainer.appendChild(row);
      });
    }
  }

  const tableBody = document.querySelector('#forecast-table-body');
  if (tableBody) {
    tableBody.innerHTML = '';
    if (perEvent.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 7;
      cell.textContent = 'Aucune donnée financière sur les évènements à venir.';
      row.appendChild(cell);
      tableBody.appendChild(row);
    } else {
      perEvent.forEach((item) => {
        const status = statusLabels[item.status] || { label: item.status, className: 'published' };
        const period = formatRange(item.startDate, item.endDate) || 'Date à confirmer';
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>
            <strong>${item.title}</strong>
            <span class="table-caption">${status.label} · ${item.city}</span>
          </td>
          <td>${period}</td>
          <td>${formatCurrency(item.pipeline)}</td>
          <td>${formatCurrency(item.secured)}</td>
          <td>${formatCurrency(item.thresholdRevenue)}</td>
          <td>${formatCurrency(item.gapToThreshold)}</td>
          <td>${item.coverage}%</td>
        `;
        tableBody.appendChild(tr);
      });
    }
  }
}

function renderEventsList() {
  const list = document.querySelector('#events-list');
  list.innerHTML = '';

  if (state.events.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'alert warning';
    empty.textContent = 'Ajoutez votre premier évènement pour commencer.';
    list.appendChild(empty);
    return;
  }

  state.events.forEach((event) => {
    const stats = computeRegistrationStats(event.id);
    const status = statusLabels[event.status] || { label: event.status, className: 'published' };
    const card = document.createElement('article');
    card.className = 'event-card';
    card.innerHTML = `
      <div class="event-card__media">
        <img src="${
          event.imageUrl || 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1200&q=80'
        }" alt="${event.title}" />
        <div class="event-card__labels">
          <span class="badge badge--category">${event.category}</span>
          <span class="badge badge--status">${status.label}</span>
        </div>
      </div>
      <div class="event-card__body">
        <div class="event-card__header">
          <h3 class="event-card__title">${event.title}</h3>
          <div class="event-card__meta">
            <span>📍 ${event.city}</span>
            <span>🗓️ ${formatRange(event.startDate, event.endDate)}</span>
            <span>🎯 Min ${event.minToConfirm} · Max ${event.maxSeats}</span>
          </div>
        </div>
        <p class="event-card__description">${event.description || 'Pas encore de description détaillée.'}</p>
        <div class="event-card__footer">
          <div class="event-card__pricing">
            <span class="event-card__price">${formatCurrency(event.basePrice)}</span>
            <span class="event-card__quota">${stats.total} pré-inscrits</span>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:0.4rem;">
            <button class="button ghost" data-action="edit-event" data-event="${event.id}">Modifier</button>
            <button class="button ghost" data-action="duplicate-event" data-event="${event.id}">Dupliquer</button>
            <button class="button ghost" data-action="publish-event" data-event="${event.id}">Publier</button>
            <button class="button ghost" data-action="close-event" data-event="${event.id}">Clore</button>
            <button class="button ghost" data-action="delete-event" data-event="${event.id}">Supprimer</button>
          </div>
        </div>
      </div>
    `;
    list.appendChild(card);
  });
}

function renderProjectList() {
  const list = document.querySelector('#project-list');
  const counter = document.querySelector('#project-count');
  if (!list) return;
  list.innerHTML = '';

  if (counter) {
    counter.textContent = `${state.events.length.toLocaleString('fr-FR')} projet(s)`;
  }

  if (state.events.length === 0) {
    state.focusProjectId = null;
    const empty = document.createElement('li');
    empty.className = 'project-empty';
    empty.textContent = 'Ajoutez un premier évènement pour consulter les dossiers associés.';
    list.appendChild(empty);
    return;
  }

  state.events
    .slice()
    .sort((a, b) => {
      const aDate = a.startDate ? new Date(`${a.startDate}T00:00`).getTime() : Number.MAX_SAFE_INTEGER;
      const bDate = b.startDate ? new Date(`${b.startDate}T00:00`).getTime() : Number.MAX_SAFE_INTEGER;
      return aDate - bDate;
    })
    .forEach((event) => {
      const stats = computeRegistrationStats(event.id);
      const progress = event.minToConfirm > 0 ? Math.round((stats.total / event.minToConfirm) * 100) : 0;
      const item = document.createElement('li');
      item.className = 'project-item';
      if (state.focusProjectId === event.id) {
        item.classList.add('is-active');
      }
      item.dataset.project = event.id;
      item.innerHTML = `
        <strong>${event.title}</strong>
        <small>${event.city} · ${progress}% du seuil · ${stats.total} pré-inscrits</small>
      `;
      list.appendChild(item);
    });
}

function renderProjectDetail(projectId) {
  const detailCard = document.querySelector('#project-detail');
  const titleEl = document.querySelector('#project-detail-title');
  const metaEl = document.querySelector('#project-detail-meta');
  const membersEl = document.querySelector('#project-members');
  const actionsEl = document.querySelector('#project-detail-actions');
  const emptyState = document.querySelector('#project-empty-state');
  if (!detailCard) return;

  if (!projectId) {
    if (emptyState) emptyState.hidden = false;
    if (metaEl) metaEl.innerHTML = '';
    if (membersEl) membersEl.innerHTML = '';
    if (actionsEl) actionsEl.hidden = true;
    return;
  }

  const event = state.events.find((item) => item.id === projectId);
  if (!event) {
    if (emptyState) emptyState.hidden = false;
    if (metaEl) metaEl.innerHTML = '';
    if (membersEl) membersEl.innerHTML = '';
    if (actionsEl) actionsEl.hidden = true;
    return;
  }

  state.focusProjectId = projectId;
  renderProjectList();

  if (emptyState) emptyState.hidden = true;
  if (titleEl) titleEl.textContent = event.title;

  const status = statusLabels[event.status] || { label: event.status, className: 'published' };
  const stats = computeRegistrationStats(event.id);
  const progress = event.minToConfirm > 0 ? Math.round((stats.total / event.minToConfirm) * 100) : 0;
  if (metaEl) {
    metaEl.innerHTML = `
      <span>${event.city} · ${formatRange(event.startDate, event.endDate)}</span>
      <span>${status.label} · ${event.category}</span>
      <span>${stats.total} pré-inscrits · ${progress}% du seuil</span>
    `;
  }

  if (actionsEl) {
    actionsEl.hidden = false;
    actionsEl.innerHTML = '';
    const openButton = document.createElement('a');
    openButton.className = 'button ghost';
    openButton.href = `./admin.html?project=${event.id}`;
    openButton.target = '_blank';
    openButton.rel = 'noopener';
    openButton.textContent = 'Ouvrir en page dédiée';
    actionsEl.appendChild(openButton);

    if (document.body.dataset.projectOnly === 'true') {
      const backButton = document.createElement('a');
      backButton.className = 'button ghost';
      backButton.href = './admin.html';
      backButton.textContent = 'Retour interface complète';
      actionsEl.appendChild(backButton);
    }
  }

  if (membersEl) {
    membersEl.innerHTML = '';
    const registrations = state.registrations.filter((registration) => registration.eventId === event.id);
    if (!registrations.length) {
      const empty = document.createElement('p');
      empty.className = 'project-empty';
      empty.textContent = 'Aucun participant inscrit pour le moment sur ce projet.';
      membersEl.appendChild(empty);
    } else {
      registrations.forEach((registration) => {
        const block = document.createElement('div');
        block.className = 'project-member';
        const header = document.createElement('strong');
        header.textContent = registration.fullName || registration.email;
        block.appendChild(header);
        const tags = document.createElement('div');
        tags.className = 'project-member__tags';
        tags.innerHTML = `
          <span>${registration.qty} place(s)</span>
          <span>${planLabel(registration.plan)}</span>
          <span>${registrationStatusLabels[registration.status] || registration.status}</span>
        `;
        block.appendChild(tags);
        const addons = summarizeAddons(event, registration.selectedAddons);
        if (addons !== '—') {
          const addonsEl = document.createElement('span');
          addonsEl.className = 'metric-caption';
          addonsEl.textContent = `Options : ${addons}`;
          block.appendChild(addonsEl);
        }
        membersEl.appendChild(block);
      });
    }
  }
}

function renderSupportThreads() {
  const list = document.querySelector('#support-thread-list');
  const emptyState = document.querySelector('#support-empty-state');
  if (!list) return;
  list.innerHTML = '';

  if (!state.supportThreads.length) {
    if (emptyState) emptyState.hidden = false;
    const conversation = document.querySelector('#support-conversation');
    if (conversation) conversation.hidden = true;
    return;
  }

  if (emptyState) emptyState.hidden = true;

  let shouldOpenDefault = false;
  if (state.activeThreadId) {
    const exists = state.supportThreads.some((thread) => thread.id === state.activeThreadId);
    if (!exists) {
      state.activeThreadId = state.supportThreads[0].id;
      shouldOpenDefault = true;
    }
  } else {
    state.activeThreadId = state.supportThreads[0].id;
    shouldOpenDefault = true;
  }

  state.supportThreads
    .slice()
    .sort((a, b) => new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime())
    .forEach((thread) => {
      const registration = thread.pre_registration_id
        ? state.registrations.find((item) => item.id === thread.pre_registration_id)
        : null;
      const eventTitle = thread.preview?.event_title || (registration ? state.events.find((event) => event.id === registration.eventId)?.title : 'Conversation client');
      const clientName = registration?.fullName || 'Client EventGo';
      const item = document.createElement('li');
      item.className = 'support-thread';
      if (state.activeThreadId === thread.id) {
        item.classList.add('is-active');
      }
      item.dataset.thread = thread.id;
      const lastMessage = thread.preview?.last_message
        ? thread.preview.last_message.slice(0, 120)
        : 'Aucun message pour le moment';
      const updatedAt = thread.preview?.last_message_at || thread.updated_at || thread.created_at;
      const formattedDate = updatedAt ? new Date(updatedAt).toLocaleString('fr-FR') : '';
      item.innerHTML = `
        <strong>${clientName}</strong>
        <small>${eventTitle}</small>
        <small>${supportStatusLabels[thread.status] || thread.status} · ${formattedDate}</small>
        <small>${lastMessage}</small>
      `;
      list.appendChild(item);
    });

  if (shouldOpenDefault && state.activeThreadId) {
    openSupportThread(state.activeThreadId);
  }
}

async function loadSupportMessages(threadId) {
  if (state.supportMessages[threadId]) {
    return state.supportMessages[threadId];
  }
  const { data, error } = await supabase
    .from('support_messages')
    .select('id,author_type,message,created_at,thread_id')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true });
  if (error) {
    console.error(error);
    state.supportMessages[threadId] = [];
    return [];
  }
  state.supportMessages[threadId] = data || [];
  return state.supportMessages[threadId];
}

function renderSupportMessages(threadId) {
  const container = document.querySelector('#support-messages');
  if (!container) return;
  container.innerHTML = '';
  const messages = state.supportMessages[threadId] || [];
  if (!messages.length) {
    const empty = document.createElement('p');
    empty.className = 'support-empty';
    empty.textContent = 'Aucun message pour l’instant.';
    container.appendChild(empty);
    return;
  }

  messages.forEach((message) => {
    const block = document.createElement('div');
    block.className = `support-message support-message--${message.author_type === 'staff' ? 'staff' : 'client'}`;
    const content = document.createElement('p');
    content.textContent = message.message;
    const meta = document.createElement('span');
    meta.className = 'support-message__meta';
    const authorLabel = message.author_type === 'staff' ? 'EventGo' : 'Client';
    meta.textContent = `${authorLabel} · ${new Date(message.created_at).toLocaleString('fr-FR')}`;
    block.appendChild(content);
    block.appendChild(meta);
    container.appendChild(block);
  });
}

async function openSupportThread(threadId) {
  if (!threadId) return;
  state.activeThreadId = threadId;
  renderSupportThreads();

  const conversation = document.querySelector('#support-conversation');
  const emptyState = document.querySelector('#support-empty-state');
  const titleEl = document.querySelector('#support-thread-title');
  const updatedEl = document.querySelector('#support-thread-updated');
  const statusSelect = document.querySelector('#support-status-select');
  if (emptyState) emptyState.hidden = true;
  if (conversation) conversation.hidden = false;

  const thread = state.supportThreads.find((item) => item.id === threadId);
  const registration = thread?.pre_registration_id
    ? state.registrations.find((item) => item.id === thread.pre_registration_id)
    : null;
  const event = registration ? state.events.find((item) => item.id === registration.eventId) : null;

  if (titleEl) {
    const eventTitle = thread?.preview?.event_title || event?.title || 'Conversation client';
    const clientName = registration?.fullName || 'Client EventGo';
    titleEl.textContent = `${clientName} — ${eventTitle}`;
  }

  if (updatedEl) {
    const updatedAt = thread?.preview?.last_message_at || thread?.updated_at || thread?.created_at;
    updatedEl.textContent = updatedAt ? new Date(updatedAt).toLocaleString('fr-FR') : '';
  }

  if (statusSelect && thread?.status) {
    statusSelect.value = thread.status;
  }

  await loadSupportMessages(threadId);
  renderSupportMessages(threadId);
}

async function updateSupportThreadStatus(threadId, status) {
  if (!threadId) return;
  const { error } = await supabase.from('support_threads').update({ status }).eq('id', threadId);
  if (error) throw error;
  const thread = state.supportThreads.find((item) => item.id === threadId);
  if (thread) {
    thread.status = status;
    thread.updated_at = new Date().toISOString();
  }
  renderSupportThreads();
  renderAutoTasks();
}

function setupSupportInteractions() {
  const list = document.querySelector('#support-thread-list');
  const form = document.querySelector('#support-reply-form');
  const input = document.querySelector('#support-reply-input');
  const statusSelect = document.querySelector('#support-status-select');

  if (list) {
    list.addEventListener('click', (event) => {
      const item = event.target.closest('.support-thread[data-thread]');
      if (!item) return;
      const threadId = item.dataset.thread;
      openSupportThread(threadId);
    });
  }

  if (form && input) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!state.activeThreadId) return;
      const message = input.value.trim();
      if (!message) return;
      const payload = { thread_id: state.activeThreadId, author_type: 'staff', message };
      const { data, error } = await supabase.from('support_messages').insert(payload).select().single();
      if (error) {
        console.error(error);
        return;
      }
      const newMessage = data || payload;
      if (!state.supportMessages[state.activeThreadId]) {
        state.supportMessages[state.activeThreadId] = [];
      }
      state.supportMessages[state.activeThreadId].push(newMessage);
      input.value = '';
      renderSupportMessages(state.activeThreadId);
      const thread = state.supportThreads.find((item) => item.id === state.activeThreadId);
      if (thread) {
        thread.preview = {
          thread_id: thread.id,
          event_title: thread.preview?.event_title || '',
          last_message: newMessage.message,
          last_message_author: 'staff',
          last_message_at: newMessage.created_at
        };
        thread.updated_at = newMessage.created_at;
      }
      renderSupportThreads();
      renderAutoTasks();
    });
  }

  if (statusSelect) {
    statusSelect.addEventListener('change', async (event) => {
      if (!state.activeThreadId) return;
      try {
        await updateSupportThreadStatus(state.activeThreadId, event.target.value);
      } catch (error) {
        console.error(error);
      }
    });
  }
}

function setupProjectsInteractions() {
  const list = document.querySelector('#project-list');
  if (list) {
    list.addEventListener('click', (event) => {
      const item = event.target.closest('.project-item[data-project]');
      if (!item) return;
      const projectId = item.dataset.project;
      renderProjectDetail(projectId);
    });
  }
}

function renderRegistrations() {
  const tbody = document.querySelector('#registrations-table');
  tbody.innerHTML = '';

  const registrations = state.filteredPendingOnly
    ? state.registrations.filter((registration) => registration.status === 'pending')
    : state.registrations;

  if (!state.activeRegistrationId && registrations.length) {
    state.activeRegistrationId = registrations[0].id;
  } else if (state.activeRegistrationId) {
    const exists = registrations.some((registration) => registration.id === state.activeRegistrationId);
    if (!exists) {
      state.activeRegistrationId = registrations[0] ? registrations[0].id : null;
    }
  }

  if (registrations.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 10;
    cell.textContent = state.filteredPendingOnly
      ? 'Aucun dossier en attente. Tous les dossiers ont été traités.'
      : 'Aucune pré-inscription enregistrée pour le moment.';
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  registrations.forEach((registration) => {
    const event = state.events.find((item) => item.id === registration.eventId);
    const transportLabel =
      registration.transportKey && event
        ? event.transports.find((item) => item.key === registration.transportKey)?.label || registration.transportKey
        : '—';

    const addonsLabel = summarizeAddons(event, registration.selectedAddons);

    const insuranceCell =
      registration.insuranceOption === 'full'
        ? `Totale 35%<br><small>${formatCurrency(registration.insuranceAmount)}</small>`
        : `Partielle 25%<br><small>${formatCurrency(registration.insuranceAmount)}</small>`;

    const tr = document.createElement('tr');
    tr.dataset.registration = registration.id;
    if (state.activeRegistrationId === registration.id) {
      tr.classList.add('is-active');
    }
    tr.innerHTML = `
      <td>${registration.fullName || '—'}</td>
      <td>${registration.email}</td>
      <td>${event ? event.title : '—'}</td>
      <td>${planLabel(registration.plan)}</td>
      <td>${transportLabel}</td>
      <td>${addonsLabel}</td>
      <td>${registration.qty}</td>
      <td>${formatCurrency(registration.estimatedTotal)}</td>
      <td>${insuranceCell}</td>
      <td>
        <select data-action="update-status" data-registration="${registration.id}">
          ${REGISTRATION_STATUS_ORDER.map(
            (status) =>
              `<option value="${status}" ${registration.status === status ? 'selected' : ''}>${
                registrationStatusLabels[status]
              }</option>`
          ).join('')}
        </select>
      </td>
    `;
    tbody.appendChild(tr);
  });

  renderDossierReview();
}

function renderDossierReview() {
  const container = document.querySelector('#dossier-review');
  if (!container) return;
  const emptyState = document.querySelector('#dossier-empty-state');
  const content = document.querySelector('#dossier-review-content');
  const meta = document.querySelector('#dossier-review-meta');
  const optionsContainer = document.querySelector('#dossier-review-options');
  const statusChip = document.querySelector('#dossier-review-status');

  if (!state.activeRegistrationId) {
    if (emptyState) emptyState.hidden = false;
    if (content) content.hidden = true;
    if (statusChip) statusChip.hidden = true;
    return;
  }

  const registration = state.registrations.find((item) => item.id === state.activeRegistrationId);
  const event = registration ? state.events.find((item) => item.id === registration.eventId) : null;

  if (!registration) {
    state.activeRegistrationId = null;
    renderDossierReview();
    return;
  }

  if (emptyState) emptyState.hidden = true;
  if (content) content.hidden = false;

  if (statusChip) {
    statusChip.hidden = false;
    statusChip.textContent = registrationStatusLabels[registration.status] || registration.status;
  }

  const programme = event ? `${event.title} · ${formatRange(event.startDate, event.endDate)}` : 'Évènement à confirmer';
  const loyaltyLabel = registration.loyaltyOptIn ? 'Fidélité activée' : 'Fidélité non activée';
  if (meta) {
    meta.innerHTML = `
      <strong>${registration.fullName || 'Contact à compléter'}</strong>
      <span>${registration.email}</span>
      <span>${programme}</span>
      <span>${registration.qty} place(s) · ${planLabel(registration.plan)} · ${loyaltyLabel}</span>
      <span>Total estimé : ${formatCurrency(registration.estimatedTotal)}</span>
    `;
  }

  if (optionsContainer) {
    optionsContainer.innerHTML = '';

    const transportLabel = event
      ? event.transports.find((item) => item.key === registration.transportKey)?.label || 'Transport libre'
      : 'Transport libre';
    const pickupLabel = event
      ? event.pickupPoints.find((item) => item.key === registration.pickupKey)?.label || 'Point à confirmer'
      : 'Point à confirmer';
    const addonsLabel = summarizeAddons(event, registration.selectedAddons);
    const insuranceLabel =
      registration.insuranceOption === 'full'
        ? 'Assurance totale 35% recommandée'
        : 'Assurance partielle 25% (optionnelle)';

    const entries = [
      {
        title: 'Coordonnées',
        values: [registration.email, loyaltyLabel]
      },
      {
        title: 'Transport & ramassage',
        values: [transportLabel, pickupLabel]
      },
      {
        title: 'Assurance',
        values: [insuranceLabel]
      },
      {
        title: 'Options',
        values: [addonsLabel !== '—' ? addonsLabel : 'Aucune option sélectionnée']
      }
    ];

    entries.forEach((entry) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'project-member';
      const title = document.createElement('strong');
      title.textContent = entry.title;
      wrapper.appendChild(title);
      const tags = document.createElement('div');
      tags.className = 'project-member__tags';
      entry.values
        .filter(Boolean)
        .forEach((value) => {
          const span = document.createElement('span');
          span.textContent = value;
          tags.appendChild(span);
        });
      wrapper.appendChild(tags);
      optionsContainer.appendChild(wrapper);
    });
  }
}

function handleDossierAction(action) {
  if (!state.activeRegistrationId) return;
  let statusToApply = null;
  if (action === 'approve') statusToApply = 'approved';
  if (action === 'awaiting_payment') statusToApply = 'awaiting_payment';
  if (action === 'needs_documents') statusToApply = 'needs_documents';
  if (action === 'cancelled') statusToApply = 'cancelled';
  if (!statusToApply) return;
  updateRegistrationStatus(state.activeRegistrationId, statusToApply).catch((error) => {
    console.error('Impossible de mettre à jour le dossier', error);
  });
}

function setupDossierInteractions() {
  const table = document.querySelector('#registrations-table');
  const filterBtn = document.querySelector('#filter-pending');

  if (table) {
    table.addEventListener('click', (event) => {
      const row = event.target.closest('tr[data-registration]');
      if (!row) return;
      const registrationId = row.dataset.registration;
      if (!registrationId) return;
      state.activeRegistrationId = registrationId;
      renderRegistrations();
    });
  }

  if (filterBtn) {
    filterBtn.addEventListener('click', () => {
      state.filteredPendingOnly = !state.filteredPendingOnly;
      filterBtn.textContent = state.filteredPendingOnly ? 'Afficher tous les dossiers' : 'Voir les en attente';
      renderRegistrations();
    });
  }

  document.addEventListener('click', (event) => {
    const actionBtn = event.target.closest('[data-dossier-action]');
    if (!actionBtn) return;
    const action = actionBtn.getAttribute('data-dossier-action');
    handleDossierAction(action);
  });
}

function renderClients() {
  const tbody = document.querySelector('#clients-table');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (state.clients.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 5;
    cell.textContent = 'Aucun client enregistré pour le moment.';
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  state.clients.forEach((client) => {
    const lastActivityValue = normalizeDateValue(client.updated_at) || normalizeDateValue(client.created_at);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${client.full_name || '—'}</td>
      <td>${client.email}</td>
      <td>${client.loyalty_opt_in ? '<span class="badge-chip">Activé</span>' : 'Inactif'}</td>
      <td>${client.loyalty_points || 0}</td>
      <td>${formatDate(lastActivityValue) || '—'}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderSettings() {
  document.querySelector('#settings-deadline').textContent = `${defaultSettings.paymentDeadlineDays} jours`;
  document.querySelector('#settings-contact').textContent = defaultSettings.contactEmail;
  document.querySelector('#settings-stripe').textContent = defaultSettings.stripePublicKey;
  document.querySelector('#settings-stripe-dashboard').setAttribute('href', defaultSettings.stripeDashboardUrl);
}

function setActiveTab(tab) {
  state.activeTab = tab;
  document.querySelector('#admin-title').textContent = TAB_TITLES[tab] || 'EventGo';

  document.querySelectorAll('.sidebar-link').forEach((button) => {
    const isActive = button.getAttribute('data-tab') === tab;
    button.classList.toggle('active', isActive);
  });

  document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
    panel.hidden = panel.getAttribute('data-tab-panel') !== tab;
  });
}

function resetFormCollections() {
  state.formCollections = {
    transports: [],
    pickups: [],
    nights: [],
    addons: []
  };
}

function renderCollection(type) {
  const container = document.querySelector(
    type === 'transports'
      ? '#transport-list'
      : type === 'pickups'
      ? '#pickup-list'
      : type === 'nights'
      ? '#night-list'
      : '#addon-list'
  );
  container.innerHTML = '';
  const items = state.formCollections[type];

  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'alert warning';
    empty.textContent = 'Aucun élément pour le moment.';
    container.appendChild(empty);
    return;
  }

  items.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'collection-item';
    row.dataset.index = index;
    row.dataset.collection = type;

    if (type === 'transports') {
      row.innerHTML = `
        <div>
          <label>Libellé<input data-field="label" type="text" value="${item.label || ''}" /></label>
        </div>
        <div>
          <label>Prix (€)<input data-field="price" type="number" min="0" step="1" value="${item.price || 0}" /></label>
        </div>
        <div class="collection-item__actions">
          <button type="button" data-action="remove-item">&times;</button>
        </div>
      `;
    } else if (type === 'pickups') {
      row.innerHTML = `
        <div>
          <label>Libellé<input data-field="label" type="text" value="${item.label || ''}" /></label>
        </div>
        <div>
          <label>Identifiant<input data-field="key" type="text" value="${item.key || ''}" /></label>
        </div>
        <div class="collection-item__actions">
          <button type="button" data-action="remove-item">&times;</button>
        </div>
      `;
    } else if (type === 'nights') {
      row.innerHTML = `
        <div>
          <label>Date<input data-field="date" type="date" value="${item.date || ''}" /></label>
        </div>
        <div>
          <label>Libellé<input data-field="label" type="text" value="${item.label || ''}" /></label>
        </div>
        <div>
          <label>Prix (€)<input data-field="price" type="number" min="0" step="1" value="${item.price || 0}" /></label>
        </div>
        <div class="collection-item__toggle">
          <label style="display:flex;align-items:center;gap:0.4rem;">
            <input data-field="enabled" type="checkbox" ${item.enabled !== false ? 'checked' : ''} /> Active
          </label>
        </div>
        <div class="collection-item__actions">
          <button type="button" data-action="remove-item">&times;</button>
        </div>
      `;
    } else {
      row.innerHTML = `
        <div>
          <label>Libellé<input data-field="label" type="text" value="${item.label || ''}" /></label>
        </div>
        <div>
          <label>Prix (€)<input data-field="price" type="number" min="0" step="1" value="${item.price || 0}" /></label>
        </div>
        <div class="collection-item__actions">
          <button type="button" data-action="remove-item">&times;</button>
        </div>
      `;
    }

    container.appendChild(row);
  });
}

function renderAllCollections() {
  renderCollection('transports');
  renderCollection('pickups');
  renderCollection('nights');
  renderCollection('addons');
}

function addCollectionItem(type, item = {}) {
  state.formCollections[type].push(item);
  renderCollection(type);
}

function removeCollectionItem(type, index) {
  state.formCollections[type].splice(index, 1);
  renderCollection(type);
}

function updateCollectionValue(type, index, field, value) {
  const target = state.formCollections[type][index];
  if (!target) return;
  if (field === 'price') {
    target[field] = Number(value || 0);
  } else if (field === 'enabled') {
    target[field] = value;
  } else {
    target[field] = value;
  }
}

function generateNightsFromDates() {
  const form = document.querySelector('#event-form');
  const start = form.date.value;
  const end = form.endDate.value;
  const feedback = document.querySelector('#event-form-feedback');
  feedback.className = '';
  feedback.textContent = '';

  if (!start || !end) {
    feedback.className = 'alert danger';
    feedback.textContent = 'Merci de renseigner une date de début et de fin.';
    return;
  }
  if (new Date(end) <= new Date(start)) {
    feedback.className = 'alert danger';
    feedback.textContent = 'La date de fin doit être postérieure à la date de début.';
    return;
  }

  const existingByDate = state.formCollections.nights.reduce((acc, night) => {
    if (night.date) acc[night.date] = night;
    return acc;
  }, {});

  const nights = [];
  let current = new Date(start);
  const endDate = new Date(end);
  while (current < endDate) {
    const iso = current.toISOString().slice(0, 10);
    const previous = existingByDate[iso];
    nights.push({
      date: iso,
      label:
        previous?.label ||
        `Nuit du ${current.toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long' })}`,
      price: Number(previous?.price || 0),
      enabled: previous?.enabled !== false
    });
    current.setDate(current.getDate() + 1);
  }

  state.formCollections.nights = nights;
  renderCollection('nights');
}

function populateEventForm(event) {
  const form = document.querySelector('#event-form');
  form.title.value = event.title;
  form.city.value = event.city;
  form.date.value = event.startDate || '';
  form.endDate.value = event.endDate || '';
  form.supervisionMode.value = event.supervisionMode || 'accompagne';
  form.category.value = event.category;
  form.status.value = event.status;
  form.minToConfirm.value = event.minToConfirm;
  form.maxSeats.value = event.maxSeats;
  form.basePrice.value = event.basePrice;
  form.imageUrl.value = event.imageUrl || '';
  form.description.value = event.description || '';

  state.formCollections.transports = event.transports.map((item) => ({ ...item }));
  state.formCollections.pickups = event.pickupPoints.map((item) => ({ ...item }));
  state.formCollections.nights = event.nights.map((item) => ({ ...item }));
  state.formCollections.addons = event.addons.map((item) => ({ ...item }));
  renderAllCollections();

  state.editingEventId = event.id;
  document.querySelector('#event-form-legend').textContent = 'Modifier un évènement';
}

function resetEventForm() {
  const form = document.querySelector('#event-form');
  form.reset();
  form.date.value = '';
  form.endDate.value = '';
  form.supervisionMode.value = 'accompagne';
  document.querySelector('#event-form-legend').textContent = 'Créer un nouvel évènement';
  state.editingEventId = null;
  resetFormCollections();
  renderAllCollections();
  document.querySelector('#event-form-feedback').textContent = '';
  document.querySelector('#event-form-feedback').className = '';
  updateEventFormHelper();
}

function updateEventFormHelper() {
  const helper = document.querySelector('#event-helper');
  if (!helper) return;
  if (state.schema?.useLegacyDate) {
    helper.textContent = 'Compatibilité Supabase : utilisez les nuitées pour gérer les séjours multi-jours.';
  } else {
    helper.textContent = 'Nouveaux formats multi-jours disponibles';
  }
}

async function syncCollection(table, eventId, items) {
  await supabase.from(table).delete().eq('event_id', eventId);
  if (!items.length) return;
  const payload = items.map((item) => ({ ...item, event_id: eventId }));
  await supabase.from(table).insert(payload);
}

function sanitizeTransports(items) {
  return items
    .filter((item) => item.label?.trim())
    .map((item) => ({
      key: item.key?.trim() || slugify(item.label),
      label: item.label.trim(),
      price: Number(item.price || 0)
    }));
}

function sanitizePickups(items) {
  return items
    .filter((item) => item.label?.trim())
    .map((item) => ({
      key: item.key?.trim() || slugify(item.label),
      label: item.label.trim()
    }));
}

function sanitizeNights(items) {
  return items
    .filter((item) => item.enabled !== false)
    .filter((item) => item.label?.trim())
    .map((item) => ({
      key: item.date ? `night-${item.date}` : `night-${slugify(item.label)}`,
      label: item.label.trim(),
      price: Number(item.price || 0)
    }));
}

function sanitizeAddons(items) {
  return items
    .filter((item) => item.label?.trim())
    .map((item) => ({
      key: item.key?.trim() || slugify(item.label),
      label: item.label.trim(),
      price: Number(item.price || 0)
    }));
}

async function handleEventFormSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const feedback = document.querySelector('#event-form-feedback');
  feedback.textContent = '';
  feedback.className = '';

  try {
    const transports = sanitizeTransports(state.formCollections.transports);
    const pickupPoints = sanitizePickups(state.formCollections.pickups);
    const nightAddons = sanitizeNights(state.formCollections.nights);
    const otherAddons = sanitizeAddons(state.formCollections.addons);

    const schema = state.schema || (await getEventSchema());
    state.schema = schema;

    const startDate = form.date.value;
    const basePayload = {
      title: form.title.value.trim(),
      city: form.city.value.trim(),
      supervision_mode: form.supervisionMode.value,
      organizer_label: 'EventGo',
      category: form.category.value,
      min_to_confirm: Number(form.minToConfirm.value || 0),
      max_seats: Number(form.maxSeats.value || 0),
      base_price: Number(form.basePrice.value || 0),
      description: form.description.value.trim(),
      image_url: form.imageUrl.value.trim() || null,
      status: form.status.value
    };

    if (schema?.useLegacyDate) {
      basePayload.date = startDate;
    } else {
      basePayload.start_date = startDate;
      basePayload.end_date = form.endDate.value || null;
    }

    if (!startDate) {
      throw new Error('Merci de renseigner la date de début.');
    }

    let eventId = state.editingEventId;
    if (eventId) {
      const { error } = await supabase.from('events').update(basePayload).eq('id', eventId);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from('events').insert(basePayload).select('id').single();
      if (error) throw error;
      eventId = data.id;
    }

    await syncCollection('event_transports', eventId, transports);
    await syncCollection('pickup_points', eventId, pickupPoints);
    await syncCollection('event_addons', eventId, [...nightAddons, ...otherAddons]);

    feedback.className = 'alert success';
    feedback.textContent = 'Évènement enregistré avec succès.';
    resetEventForm();
    await loadData();
  } catch (error) {
    console.error(error);
    feedback.className = 'alert danger';
    feedback.textContent = error.message || "Impossible d’enregistrer l’évènement.";
  }
}

async function loadData(attempt = 0) {
  const { select, orderColumn, schema } = await getEventQueryParts();
  let query = supabase.from('events').select(select);
  if (orderColumn) {
    query = query.order(orderColumn, { ascending: true });
  }
  const { data: eventsData, error: eventsError } = await query;

  if (eventsError) {
    console.error(eventsError);
    if (attempt < 3 && handleEventQueryError(eventsError)) {
      return loadData(attempt + 1);
    }
    return;
  }

  state.schema = schema;
  updateEventFormHelper();
  state.events = Array.isArray(eventsData) ? eventsData.map(normalizeEvent) : [];

  const { data: registrationsData, error: registrationsError } = await supabase
    .from('pre_registrations')
    .select('*')
    .order('created_at', { ascending: false });

  if (registrationsError) {
    console.error(registrationsError);
    state.registrations = [];
  } else {
    state.registrations = registrationsData.map(normalizeRegistration);
  }

  const { data: clientsData, error: clientsError } = await supabase
    .from('client_profiles')
    .select('id,full_name,email,loyalty_opt_in,loyalty_points,updated_at,created_at')
    .order('updated_at', { ascending: false });

  if (clientsError) {
    console.error(clientsError);
    state.clients = [];
  } else {
    state.clients = clientsData || [];
  }

  const { data: threadsData, error: threadsError } = await supabase
    .from('support_threads')
    .select('id,status,created_at,updated_at,user_id,pre_registration_id')
    .order('updated_at', { ascending: false });

  let threadPreviewData = [];
  if (!threadsError) {
    const { data: viewData, error: viewError } = await supabase
      .from('client_trip_chat_view')
      .select('thread_id,event_title,last_message_at,last_message_author,last_message');
    if (viewError) {
      console.error(viewError);
    } else if (Array.isArray(viewData)) {
      threadPreviewData = viewData;
    }
  }

  if (threadsError) {
    console.error(threadsError);
    state.supportThreads = [];
  } else {
    state.supportThreads = Array.isArray(threadsData)
      ? threadsData.map((thread) => ({
          ...thread,
          preview: threadPreviewData.find((item) => item.thread_id === thread.id) || null
        }))
      : [];
  }

  renderDashboard();
  renderEventsList();
  renderProjectList();
  if (!state.focusProjectId && state.events.length) {
    state.focusProjectId = state.events[0].id;
  }
  renderProjectDetail(state.focusProjectId);
  renderRegistrations();
  renderClients();
  renderSupportThreads();
  if (!state.activeThreadId && state.supportThreads.length) {
    openSupportThread(state.supportThreads[0].id);
  }
  renderSettings();
}

async function updateRegistrationStatus(registrationId, status) {
  const { error } = await supabase.from('pre_registrations').update({ status }).eq('id', registrationId);
  if (error) throw error;
  const registration = state.registrations.find((item) => item.id === registrationId);
  if (registration) registration.status = status;
  renderDashboard();
  renderRegistrations();
  renderProjectDetail(state.focusProjectId);
}

async function updateEventStatus(eventId, status) {
  const { error } = await supabase.from('events').update({ status }).eq('id', eventId);
  if (error) throw error;
  const event = state.events.find((item) => item.id === eventId);
  if (event) event.status = status;
  renderDashboard();
  renderEventsList();
  renderProjectList();
  renderProjectDetail(state.focusProjectId);
}

async function confirmThreshold(eventId) {
  const { error } = await supabase
    .from('pre_registrations')
    .update({ status: 'invited_to_pay' })
    .eq('event_id', eventId)
    .eq('status', 'pending');
  if (error) throw error;
  await updateEventStatus(eventId, 'confirmed');
  await loadData();
}

async function deleteEvent(eventId) {
  await supabase.from('events').delete().eq('id', eventId);
  state.events = state.events.filter((event) => event.id !== eventId);
  renderDashboard();
  renderEventsList();
  if (state.focusProjectId === eventId) {
    state.focusProjectId = state.events[0]?.id || null;
  }
  renderProjectList();
  renderProjectDetail(state.focusProjectId);
}

async function duplicateEvent(eventId) {
  const original = state.events.find((item) => item.id === eventId);
  if (!original) return;

  const schema = state.schema || (await getEventSchema());
  const payload = {
    title: `${original.title} (copie)`,
    city: original.city,
    supervision_mode: original.supervisionMode || 'accompagne',
    organizer_label: original.organizerLabel || 'EventGo',
    category: original.category,
    min_to_confirm: original.minToConfirm,
    max_seats: original.maxSeats,
    base_price: original.basePrice,
    description: original.description,
    image_url: original.imageUrl,
    status: 'draft'
  };

  if (schema?.useLegacyDate) {
    payload.date = original.startDate;
  } else {
    payload.start_date = original.startDate;
    payload.end_date = original.endDate || null;
  }

  const { data, error } = await supabase.from('events').insert(payload).select('id').single();
  if (error) throw error;
  const newEventId = data.id;

  await syncCollection('event_transports', newEventId, original.transports);
  await syncCollection('pickup_points', newEventId, original.pickupPoints);
  await syncCollection(
    'event_addons',
    newEventId,
    [...sanitizeNights(original.nights), ...sanitizeAddons(original.addons)]
  );

  await loadData();
}

function exportRegistrationsCsv() {
  if (state.registrations.length === 0) return;

  const headers = ['Nom', 'Email', 'Évènement', 'Plan', 'Transport', 'Pickup', 'Qté', 'Add-ons', 'Total estimé', 'Statut'];
  const rows = state.registrations.map((registration) => {
    const event = state.events.find((item) => item.id === registration.eventId);
    const transportLabel =
      registration.transportKey && event
        ? event.transports.find((item) => item.key === registration.transportKey)?.label || registration.transportKey
        : '';
    const pickupLabel =
      registration.pickupKey && event
        ? event.pickupPoints.find((item) => item.key === registration.pickupKey)?.label || registration.pickupKey
        : '';
    const addonsLabel = summarizeAddons(event, registration.selectedAddons);

    return [
      registration.fullName || '',
      registration.email,
      event ? event.title : '',
      registration.plan,
      transportLabel,
      pickupLabel,
      registration.qty,
      addonsLabel,
      registration.estimatedTotal,
      registration.status
    ];
  });

  const csvContent = [headers, ...rows]
    .map((line) =>
      line
        .map((value) => {
          const stringValue = value !== null && value !== undefined ? String(value) : '';
          if (stringValue.includes(';') || stringValue.includes('"')) {
            return `"${stringValue.replace(/"/g, '""')}"`;
          }
          return stringValue;
        })
        .join(';')
    )
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `eventgo-preinscriptions-${Date.now()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

function handleSidebarNavigation() {
  document.querySelectorAll('.sidebar-link').forEach((button) => {
    button.addEventListener('click', (event) => {
      const tab = event.currentTarget.getAttribute('data-tab');
      setActiveTab(tab);
    });
  });
}

function setupFormCollections() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.getAttribute('data-action');

    if (action === 'add-transport') {
      addCollectionItem('transports', { label: '', price: 0 });
    } else if (action === 'add-pickup') {
      addCollectionItem('pickups', { label: '', key: '' });
    } else if (action === 'add-night') {
      addCollectionItem('nights', { date: '', label: '', price: 0, enabled: true });
    } else if (action === 'generate-nights') {
      generateNightsFromDates();
    } else if (action === 'add-addon') {
      addCollectionItem('addons', { label: '', price: 0 });
    } else if (action === 'remove-item') {
      const row = button.closest('.collection-item');
      const type = row?.dataset.collection;
      const index = Number(row?.dataset.index || 0);
      if (type) removeCollectionItem(type, index);
    }
  });

  document.addEventListener('input', (event) => {
    const input = event.target;
    const row = input.closest('.collection-item');
    if (!row) return;
    const type = row.dataset.collection;
    const index = Number(row.dataset.index || 0);
    const field = input.getAttribute('data-field');
    if (!type || !field) return;
    const value = field === 'price' ? Number(input.value || 0) : input.value;
    updateCollectionValue(type, index, field, value);
  });

  document.addEventListener('change', (event) => {
    const input = event.target;
    if (input.getAttribute('data-field') === 'enabled') {
      const row = input.closest('.collection-item');
      if (!row) return;
      const type = row.dataset.collection;
      const index = Number(row.dataset.index || 0);
      updateCollectionValue(type, index, 'enabled', input.checked);
      renderAllCollections();
    }
  });
}

function setupEventDelegation() {
  document.body.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.getAttribute('data-action');
    const eventId = button.getAttribute('data-event');

    try {
      switch (action) {
        case 'confirm-threshold':
          await confirmThreshold(eventId);
          break;
        case 'publish-event':
          await updateEventStatus(eventId, 'published');
          break;
        case 'close-event':
          await updateEventStatus(eventId, 'closed');
          break;
        case 'edit-event': {
          const selected = state.events.find((item) => item.id === eventId);
          if (!selected) return;
          populateEventForm(selected);
          setActiveTab('events');
          break;
        }
        case 'duplicate-event':
          await duplicateEvent(eventId);
          break;
        case 'delete-event':
          if (window.confirm('Supprimer définitivement cet évènement ?')) {
            await deleteEvent(eventId);
          }
          break;
        default:
          break;
      }
    } catch (error) {
      console.error(error);
      alert("Impossible d’exécuter l’action demandée.");
    }
  });

  document.body.addEventListener('change', async (event) => {
    const select = event.target.closest('select[data-action="update-status"]');
    if (!select) return;
    const registrationId = select.getAttribute('data-registration');
    try {
      await updateRegistrationStatus(registrationId, select.value);
    } catch (error) {
      console.error(error);
      alert('Mise à jour du statut impossible.');
    }
  });

  document.querySelector('#export-btn').addEventListener('click', exportRegistrationsCsv);
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.target;
  const feedback = document.querySelector('#login-feedback');
  feedback.textContent = '';
  feedback.className = '';

  const email = form.email.value.trim();
  const password = form.password.value;

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    feedback.className = 'alert danger';
    feedback.textContent = 'Connexion impossible. Vérifiez vos identifiants.';
    return;
  }

  feedback.className = 'alert success';
  feedback.textContent = 'Connexion réussie, chargement du back-office…';
}

async function handleLogout() {
  await supabase.auth.signOut();
}

function updateViewForSession(session) {
  state.session = session;
  const loginView = document.querySelector('#login-view');
  const appView = document.querySelector('#admin-app');

  if (session) {
    loginView.hidden = true;
    appView.hidden = false;
    setActiveTab(state.activeTab);
    loadData();
  } else {
    loginView.hidden = false;
    appView.hidden = true;
    resetEventForm();
  }
}

async function initialize() {
  document.querySelector('#login-form').addEventListener('submit', handleLogin);
  document.querySelector('#logout-btn').addEventListener('click', handleLogout);
  document.querySelector('#event-form').addEventListener('submit', handleEventFormSubmit);
  document.querySelector('#event-form-reset').addEventListener('click', resetEventForm);

  handleSidebarNavigation();
  setupFormCollections();
  setupEventDelegation();
  hydrateLocalState();
  setupNotesAndTodos();
  setupDossierInteractions();
  setupProjectsInteractions();
  setupSupportInteractions();
  renderAllCollections();

  const {
    data: { session }
  } = await supabase.auth.getSession();
  updateViewForSession(session);

  supabase.auth.onAuthStateChange((_event, newSession) => {
    updateViewForSession(newSession);
  });
}

initialize();
