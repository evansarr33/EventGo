import { events as seededEvents, defaultSettings } from './data.js';

const eventsKey = 'eventgo.events.v1';
const registrationsKey = 'eventgo.preRegistrations.v1';
const adminSessionKey = 'eventgo.adminSession';

const state = {
  events: [],
  registrations: [],
  session: null,
  activeTab: 'dashboard'
};

function loadEvents() {
  try {
    const value = window.localStorage.getItem(eventsKey);
    if (!value) return [...seededEvents];
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return [...seededEvents];
  } catch (error) {
    console.warn('Impossible de charger les événements, utilisation des données par défaut.');
    return [...seededEvents];
  }
}

function saveEvents(events) {
  window.localStorage.setItem(eventsKey, JSON.stringify(events));
}

function loadRegistrations() {
  try {
    const value = window.localStorage.getItem(registrationsKey);
    return value ? JSON.parse(value) : [];
  } catch (error) {
    console.warn('Impossible de charger les pré-inscriptions.');
    return [];
  }
}

function saveRegistrations(registrations) {
  window.localStorage.setItem(registrationsKey, JSON.stringify(registrations));
}

function loadSession() {
  try {
    const value = window.localStorage.getItem(adminSessionKey);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    return null;
  }
}

function saveSession(session) {
  window.localStorage.setItem(adminSessionKey, JSON.stringify(session));
}

function clearSession() {
  window.localStorage.removeItem(adminSessionKey);
}

function computeRegistrationStats(eventId) {
  const registrations = state.registrations.filter((registration) => registration.eventId === eventId);
  const aggregated = registrations.reduce(
    (acc, registration) => {
      const status = registration.status || 'pending';
      acc.total += registration.qty;
      acc[status] = (acc[status] || 0) + registration.qty;
      return acc;
    },
    { total: 0 }
  );
  return { registrations, aggregated };
}

function determineEventStatus(event, aggregated) {
  const paidSeats = aggregated.paid || 0;
  const totalSeats = aggregated.total || 0;
  if (paidSeats >= event.minToConfirm) return { label: 'Confirmé', className: 'confirme' };
  if (totalSeats >= event.maxSeats) return { label: 'Complet', className: 'complet' };
  return { label: 'En vente', className: 'en-vente' };
}

function renderDashboard() {
  const tbody = document.querySelector('#dashboard-events');
  tbody.innerHTML = '';

  state.events.forEach((event) => {
    const { aggregated } = computeRegistrationStats(event.id);
    const status = determineEventStatus(event, aggregated);
    const totalSeats = aggregated.total || 0;
    const progress = Math.min(100, Math.round((totalSeats / event.minToConfirm) * 100));

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${event.title}</strong><br><small>${event.city} — ${new Date(event.date + 'T00:00').toLocaleDateString('fr-FR')}</small></td>
      <td>${event.category}</td>
      <td>${event.minToConfirm}</td>
      <td>${event.maxSeats}</td>
      <td>${totalSeats}</td>
      <td>${progress}%</td>
      <td><span class="status-pill ${status.className}">${status.label}</span></td>
      <td>
        <button class="button secondary" data-action="confirm-threshold" data-event="${event.id}">Seuil atteint</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function renderEventsList() {
  const list = document.querySelector('#events-list');
  list.innerHTML = '';

  state.events.forEach((event) => {
    const item = document.createElement('article');
    item.className = 'event-card';
    item.innerHTML = `
      <div class="event-body">
        <div class="badge">${event.category}</div>
        <h3>${event.title}</h3>
        <p>${event.description}</p>
        <div class="event-meta">
          <span>📍 ${event.city}</span>
          <span>📅 ${new Date(event.date + 'T00:00').toLocaleDateString('fr-FR')}</span>
          <span>🎯 Min ${event.minToConfirm} — Max ${event.maxSeats}</span>
        </div>
        <div class="event-footer">
          <span>Base ${new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(event.basePrice)}</span>
          <div style="display:flex; gap:0.5rem;">
            <button class="button secondary" data-action="edit-event" data-event="${event.id}">Modifier</button>
            <button class="button secondary" data-action="duplicate-event" data-event="${event.id}">Dupliquer</button>
            <button class="button secondary" data-action="delete-event" data-event="${event.id}">Supprimer</button>
          </div>
        </div>
      </div>
    `;
    list.appendChild(item);
  });
}

function renderRegistrations() {
  const tbody = document.querySelector('#registrations-table');
  tbody.innerHTML = '';

  if (state.registrations.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 8;
    cell.textContent = 'Aucune pré-inscription enregistrée encore.';
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  state.registrations.forEach((registration) => {
    const event = state.events.find((item) => item.id === registration.eventId);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${registration.fullName}</td>
      <td>${registration.email}</td>
      <td>${event ? event.title : '—'}</td>
      <td>${registration.plan}</td>
      <td>${registration.transport || '—'}</td>
      <td>${registration.qty}</td>
      <td>${new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(registration.estimatedTotal)}</td>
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

function renderSettings() {
  document.querySelector('#settings-deadline').textContent = `${defaultSettings.paymentDeadlineDays} jours`;
  document.querySelector('#settings-contact').textContent = defaultSettings.contactEmail;
  document.querySelector('#settings-stripe').textContent = defaultSettings.stripePublicKey;
  document.querySelector('#settings-stripe-dashboard').setAttribute('href', defaultSettings.stripeDashboardUrl);
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('[data-tab]').forEach((element) => {
    element.classList.toggle('active', element.getAttribute('data-tab') === tab);
  });
  document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
    panel.hidden = panel.getAttribute('data-tab-panel') !== tab;
  });
}

function populateForm(event) {
  const form = document.querySelector('#event-form');
  form.dataset.editing = event ? event.id : '';
  form.title.value = event ? event.title : '';
  form.city.value = event ? event.city : 'Bordeaux';
  form.date.value = event ? event.date : '';
  form.category.value = event ? event.category : 'Sport';
  form.minToConfirm.value = event ? event.minToConfirm : 20;
  form.maxSeats.value = event ? event.maxSeats : 50;
  form.basePrice.value = event ? event.basePrice : 0;
  form.description.value = event ? event.description : '';
}

function handleEventFormSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const payload = {
    id: form.dataset.editing || crypto.randomUUID(),
    title: form.title.value.trim(),
    city: form.city.value.trim(),
    date: form.date.value,
    category: form.category.value,
    minToConfirm: Number(form.minToConfirm.value),
    maxSeats: Number(form.maxSeats.value),
    basePrice: Number(form.basePrice.value),
    description: form.description.value.trim(),
    image: 'https://images.unsplash.com/photo-1489515217757-5fd1be406fef?auto=format&fit=crop&w=1200&q=80',
    pickupPoints: [],
    transports: [],
    addons: [],
    stats: { pending: 0, invited: 0, paid: 0, cancelled: 0 }
  };

  if (!payload.title || !payload.date) {
    alert('Titre et date obligatoires.');
    return;
  }

  const existsIndex = state.events.findIndex((item) => item.id === payload.id);
  if (existsIndex >= 0) {
    state.events[existsIndex] = { ...state.events[existsIndex], ...payload };
  } else {
    state.events.push(payload);
  }

  saveEvents(state.events);
  renderDashboard();
  renderEventsList();
  form.reset();
  form.dataset.editing = '';
}

function duplicateEvent(eventId) {
  const event = state.events.find((item) => item.id === eventId);
  if (!event) return;
  const copy = {
    ...event,
    id: crypto.randomUUID(),
    title: `${event.title} (copie)`
  };
  state.events.push(copy);
  saveEvents(state.events);
  renderDashboard();
  renderEventsList();
}

function deleteEvent(eventId) {
  if (!window.confirm('Supprimer définitivement cet événement ?')) return;
  state.events = state.events.filter((event) => event.id !== eventId);
  saveEvents(state.events);
  renderDashboard();
  renderEventsList();
}

function confirmThreshold(eventId) {
  const event = state.events.find((item) => item.id === eventId);
  if (!event) return;
  const { aggregated } = computeRegistrationStats(eventId);
  const totalSeats = aggregated.total || 0;
  if (totalSeats < event.minToConfirm) {
    alert("Le minimum n'est pas encore atteint avec les pré-inscriptions actuelles.");
    return;
  }
  alert('Seuil atteint : envoyez vos invitations Stripe depuis votre dashboard.');
}

function updateRegistrationStatus(registrationId, status) {
  const index = state.registrations.findIndex((item) => item.id === registrationId);
  if (index < 0) return;
  state.registrations[index].status = status;
  saveRegistrations(state.registrations);
  renderRegistrations();
  renderDashboard();
}

function exportRegistrations() {
  const header = ['Nom', 'Email', 'Événement', 'Plan', 'Transport', 'Quantité', 'Total estimé', 'Statut', 'Créé le'];
  const rows = state.registrations.map((registration) => {
    const event = state.events.find((item) => item.id === registration.eventId);
    return [
      registration.fullName,
      registration.email,
      event ? event.title : registration.eventId,
      registration.plan,
      registration.transport,
      registration.qty,
      registration.estimatedTotal,
      registration.status,
      registration.createdAt
    ];
  });

  const csv = [header, ...rows]
    .map((line) => line.map((value) => `"${value ?? ''}"`).join(','))
    .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'eventgo-pre-registrations.csv');
  link.click();
  URL.revokeObjectURL(url);
}

function handleLogin(event) {
  event.preventDefault();
  const form = event.target;
  const email = form.email.value.trim();
  const password = form.password.value.trim();

  if (email === 'admin@eventgo.fr' && password === 'eventgo2024') {
    state.session = { email, loggedInAt: new Date().toISOString() };
    saveSession(state.session);
    document.querySelector('#login-view').hidden = true;
    document.querySelector('#admin-app').hidden = false;
    renderAll();
  } else {
    const feedback = document.querySelector('#login-feedback');
    feedback.className = 'alert danger';
    feedback.textContent = 'Identifiants invalides. Essayez admin@eventgo.fr / eventgo2024';
  }
}

function handleLogout() {
  clearSession();
  state.session = null;
  document.querySelector('#login-view').hidden = false;
  document.querySelector('#admin-app').hidden = true;
}

function init() {
  state.events = loadEvents();
  state.registrations = loadRegistrations();
  state.session = loadSession();

  document.querySelector('#event-form').addEventListener('submit', handleEventFormSubmit);
  document.querySelector('#export-btn').addEventListener('click', exportRegistrations);
  document.querySelector('#logout-btn').addEventListener('click', handleLogout);

  document.querySelector('#tabs').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-tab]');
    if (!tab) return;
    switchTab(tab.getAttribute('data-tab'));
  });

  document.body.addEventListener('click', (event) => {
    const target = event.target.closest('button[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    const id = target.getAttribute('data-event');
    if (action === 'edit-event') {
      const eventData = state.events.find((item) => item.id === id);
      populateForm(eventData);
      switchTab('events');
    }
    if (action === 'duplicate-event') duplicateEvent(id);
    if (action === 'delete-event') deleteEvent(id);
    if (action === 'confirm-threshold') confirmThreshold(id);
  });

  document.body.addEventListener('change', (event) => {
    const target = event.target;
    if (target.matches('select[data-action="update-status"]')) {
      updateRegistrationStatus(target.getAttribute('data-registration'), target.value);
    }
  });

  document.querySelector('#login-form').addEventListener('submit', handleLogin);

  if (state.session) {
    document.querySelector('#login-view').hidden = true;
    document.querySelector('#admin-app').hidden = false;
    renderAll();
  } else {
    document.querySelector('#login-view').hidden = false;
    document.querySelector('#admin-app').hidden = true;
  }
}

function renderAll() {
  renderDashboard();
  renderEventsList();
  renderRegistrations();
  renderSettings();
  switchTab(state.activeTab);
}

init();
