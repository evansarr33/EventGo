import { supabase, getEventQueryParts, getEventSchema, handleEventQueryError } from './supabaseClient.js';
import { defaultSettings } from './settings.js';

const TAB_TITLES = {
  dashboard: 'Accueil & KPIs',
  events: 'Annonces & programmes',
  clients: 'Clients & fidélité',
  registrations: 'Support & pré-inscriptions',
  settings: 'Paramètres'
};

const statusLabels = {
  draft: { label: 'Brouillon', className: 'draft' },
  published: { label: 'Publié', className: 'published' },
  confirmed: { label: 'Confirmé', className: 'confirmed' },
  closed: { label: 'Clôturé', className: 'closed' }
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
  schema: null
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
    { total: 0, pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0 }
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
    { total: 0, pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0 }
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
    summary.pending += revenue.pending;
    summary.invited += revenue.invited_to_pay;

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

function renderRegistrations() {
  const tbody = document.querySelector('#registrations-table');
  tbody.innerHTML = '';

  if (state.registrations.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 10;
    cell.textContent = 'Aucune pré-inscription enregistrée pour le moment.';
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  state.registrations.forEach((registration) => {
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
          <option value="pending" ${registration.status === 'pending' ? 'selected' : ''}>pending</option>
          <option value="invited_to_pay" ${registration.status === 'invited_to_pay' ? 'selected' : ''}>invited_to_pay</option>
          <option value="paid" ${registration.status === 'paid' ? 'selected' : ''}>paid</option>
          <option value="cancelled" ${registration.status === 'cancelled' ? 'selected' : ''}>cancelled</option>
        </select>
      </td>
    `;
    tbody.appendChild(tr);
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

  renderDashboard();
  renderEventsList();
  renderRegistrations();
  renderClients();
  renderSettings();
}

async function updateRegistrationStatus(registrationId, status) {
  const { error } = await supabase.from('pre_registrations').update({ status }).eq('id', registrationId);
  if (error) throw error;
  const registration = state.registrations.find((item) => item.id === registrationId);
  if (registration) registration.status = status;
  renderDashboard();
}

async function updateEventStatus(eventId, status) {
  const { error } = await supabase.from('events').update({ status }).eq('id', eventId);
  if (error) throw error;
  const event = state.events.find((item) => item.id === eventId);
  if (event) event.status = status;
  renderDashboard();
  renderEventsList();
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
