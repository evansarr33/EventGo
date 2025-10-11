import { supabase } from './supabaseClient.js';
import { defaultSettings } from './settings.js';

const state = {
  events: [],
  registrations: [],
  session: null,
  activeTab: 'dashboard',
  editingEventId: null,
  formMode: 'create',
  loading: false
};

const statusLabels = {
  draft: { label: 'Brouillon', className: 'brouillon' },
  published: { label: 'Publié', className: 'publie' },
  confirmed: { label: 'Confirmé', className: 'confirme' },
  closed: { label: 'Clôturé', className: 'cloture' }
};

function formatCurrency(value) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));
}

function formatDate(date) {
  return date ? new Date(`${date}T00:00`).toLocaleDateString('fr-FR') : '';
}

function normalizeEvent(raw) {
  return {
    id: raw.id,
    title: raw.title,
    city: raw.city,
    date: raw.date,
    category: raw.category,
    imageUrl: raw.image_url,
    description: raw.description || '',
    minToConfirm: Number(raw.min_to_confirm || 0),
    maxSeats: Number(raw.max_seats || 0),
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
      : []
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
    status: raw.status,
    paymentIntentId: raw.payment_intent_id || null
  };
}

function computeRegistrationStats(eventId) {
  const registrations = state.registrations.filter((registration) => registration.eventId === eventId);
  const aggregated = registrations.reduce(
    (acc, registration) => {
      const status = registration.status || 'pending';
      const qty = Number(registration.qty || 0);
      acc.total += qty;
      acc[status] = (acc[status] || 0) + qty;
      return acc;
    },
    { total: 0, pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0 }
  );
  return { registrations, aggregated };
}

function getStatusLabel(event) {
  return statusLabels[event.status] || { label: event.status, className: 'publie' };
}

function renderDashboard() {
  const tbody = document.querySelector('#dashboard-events');
  tbody.innerHTML = '';

  if (state.events.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 8;
    cell.textContent = 'Aucun évènement enregistré pour le moment.';
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  state.events.forEach((event) => {
    const { aggregated } = computeRegistrationStats(event.id);
    const status = getStatusLabel(event);
    const progress = event.minToConfirm > 0 ? Math.min(100, Math.round((aggregated.total / event.minToConfirm) * 100)) : 0;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${event.title}</strong><br><small>${event.city} — ${formatDate(event.date)}</small></td>
      <td>${event.category}</td>
      <td>${event.minToConfirm}</td>
      <td>${event.maxSeats}</td>
      <td>${aggregated.total}</td>
      <td>${progress}%</td>
      <td><span class="status-pill ${status.className}">${status.label}</span></td>
      <td>
        <button class="button secondary" data-action="confirm-threshold" data-event="${event.id}" ${
          event.status !== 'published' ? 'disabled' : ''
        }>Seuil atteint</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function renderEventsList() {
  const list = document.querySelector('#events-list');
  list.innerHTML = '';

  state.events.forEach((event) => {
    const card = document.createElement('article');
    card.className = 'event-card';
    const status = getStatusLabel(event);

    card.innerHTML = `
      <div class="event-body">
        <div class="badge">${event.category}</div>
        <h3>${event.title}</h3>
        <p>${event.description || 'Pas encore de description détaillée.'}</p>
        <div class="event-meta">
          <span>📍 ${event.city}</span>
          <span>📅 ${formatDate(event.date)}</span>
          <span>🎯 Min ${event.minToConfirm} — Max ${event.maxSeats}</span>
        </div>
        <div class="event-meta" style="justify-content: space-between;">
          <span>Statut : <strong>${status.label}</strong></span>
          <span>Base ${formatCurrency(event.basePrice)}</span>
        </div>
        <div class="event-footer">
          <div style="display:flex; flex-wrap: wrap; gap:0.5rem;">
            <button class="button secondary" data-action="publish-event" data-event="${event.id}">Publier</button>
            <button class="button secondary" data-action="close-event" data-event="${event.id}">Clore</button>
            <button class="button secondary" data-action="edit-event" data-event="${event.id}">Modifier</button>
            <button class="button secondary" data-action="duplicate-event" data-event="${event.id}">Dupliquer</button>
            <button class="button secondary" data-action="delete-event" data-event="${event.id}">Supprimer</button>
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
    cell.colSpan = 8;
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

    const addonsLabel = registration.selectedAddons.length
      ? registration.selectedAddons
          .map((key) => event?.addons.find((addon) => addon.key === key)?.label || key)
          .join(', ')
      : '—';

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${registration.fullName || '—'}</td>
      <td>${registration.email}</td>
      <td>${event ? event.title : '—'}</td>
      <td>${registration.plan}</td>
      <td>${transportLabel}</td>
      <td>${registration.qty}</td>
      <td>${formatCurrency(registration.estimatedTotal)}</td>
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

function setFormMode(mode, eventId = null) {
  state.formMode = mode;
  state.editingEventId = eventId;
  const legend = document.querySelector('#event-form-legend');
  legend.textContent = mode === 'edit' ? 'Modifier un évènement' : 'Créer un nouvel évènement';
}

function parseTransportInput(value) {
  const lines = value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.map((line) => {
    const [key, label, price] = line.split('|').map((part) => part.trim());
    if (!key || !label) {
      throw new Error('Format transport invalide. Utilisez key|label|prix.');
    }
    return { key, label, price: Number(price || 0) };
  });
}

function parsePickupInput(value) {
  const lines = value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.map((line) => {
    const [key, label] = line.split('|').map((part) => part.trim());
    if (!key || !label) {
      throw new Error('Format point de ramassage invalide. Utilisez key|label.');
    }
    return { key, label };
  });
}

function parseAddonInput(value) {
  const lines = value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.map((line) => {
    const [key, label, price] = line.split('|').map((part) => part.trim());
    if (!key || !label) {
      throw new Error('Format addon invalide. Utilisez key|label|prix.');
    }
    return { key, label, price: Number(price || 0) };
  });
}

function populateEventForm(event) {
  const form = document.querySelector('#event-form');
  form.title.value = event.title;
  form.city.value = event.city;
  form.date.value = event.date;
  form.category.value = event.category;
  form.minToConfirm.value = event.minToConfirm;
  form.maxSeats.value = event.maxSeats;
  form.basePrice.value = event.basePrice;
  form.description.value = event.description || '';
  form.imageUrl.value = event.imageUrl || '';
  form.status.value = event.status;
  form.transports.value = event.transports.map((item) => `${item.key}|${item.label}|${item.price}`).join('\n');
  form.pickups.value = event.pickupPoints.map((item) => `${item.key}|${item.label}`).join('\n');
  form.addons.value = event.addons.map((item) => `${item.key}|${item.label}|${item.price}`).join('\n');
}

function resetEventForm() {
  const form = document.querySelector('#event-form');
  form.reset();
  setFormMode('create');
}

async function syncCollection(table, eventId, items) {
  await supabase.from(table).delete().eq('event_id', eventId);
  if (items.length === 0) return;
  const payload = items.map((item) => ({ ...item, event_id: eventId }));
  await supabase.from(table).insert(payload);
}

async function handleEventFormSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const feedback = document.querySelector('#event-form-feedback');
  feedback.textContent = '';
  feedback.className = '';

  try {
    const transports = parseTransportInput(form.transports.value);
    const pickupPoints = parsePickupInput(form.pickups.value);
    const addons = parseAddonInput(form.addons.value);

    const basePayload = {
      title: form.title.value.trim(),
      city: form.city.value.trim(),
      date: form.date.value,
      category: form.category.value,
      min_to_confirm: Number(form.minToConfirm.value || 0),
      max_seats: Number(form.maxSeats.value || 0),
      base_price: Number(form.basePrice.value || 0),
      description: form.description.value.trim(),
      image_url: form.imageUrl.value.trim() || null,
      status: form.status.value
    };

    let eventId = state.editingEventId;
    if (state.formMode === 'edit' && eventId) {
      const { error: updateError } = await supabase.from('events').update(basePayload).eq('id', eventId);
      if (updateError) throw updateError;
    } else {
      const { data, error: insertError } = await supabase.from('events').insert(basePayload).select('id').single();
      if (insertError) throw insertError;
      eventId = data.id;
    }

    await syncCollection('event_transports', eventId, transports);
    await syncCollection('pickup_points', eventId, pickupPoints);
    await syncCollection('event_addons', eventId, addons);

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

async function loadData() {
  state.loading = true;
  const { data: eventsData, error: eventsError } = await supabase
    .from('events')
    .select(
      `id,title,city,date,category,image_url,description,min_to_confirm,max_seats,base_price,status,
       event_transports(id,key,label,price),
       pickup_points(id,key,label),
       event_addons(id,key,label,price)`
    )
    .order('date', { ascending: true });

  if (eventsError) {
    console.error(eventsError);
    return;
  }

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

  renderDashboard();
  renderEventsList();
  renderRegistrations();
  renderSettings();
  state.loading = false;
}

async function updateRegistrationStatus(registrationId, status) {
  const { error } = await supabase.from('pre_registrations').update({ status }).eq('id', registrationId);
  if (error) throw error;
  const registration = state.registrations.find((item) => item.id === registrationId);
  if (registration) {
    registration.status = status;
  }
  renderDashboard();
}

async function updateEventStatus(eventId, status) {
  const { error } = await supabase.from('events').update({ status }).eq('id', eventId);
  if (error) throw error;
  const event = state.events.find((item) => item.id === eventId);
  if (event) {
    event.status = status;
  }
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

  const payload = {
    title: `${original.title} (copie)`,
    city: original.city,
    date: original.date,
    category: original.category,
    min_to_confirm: original.minToConfirm,
    max_seats: original.maxSeats,
    base_price: original.basePrice,
    description: original.description,
    image_url: original.imageUrl,
    status: 'draft'
  };

  const { data, error } = await supabase.from('events').insert(payload).select('id').single();
  if (error) throw error;
  const newEventId = data.id;

  await syncCollection('event_transports', newEventId, original.transports);
  await syncCollection('pickup_points', newEventId, original.pickupPoints);
  await syncCollection('event_addons', newEventId, original.addons);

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
    const addonsLabel = registration.selectedAddons.length
      ? registration.selectedAddons
          .map((key) => event?.addons.find((addon) => addon.key === key)?.label || key)
          .join(', ')
      : '';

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

function handleTabNavigation() {
  document.querySelector('#tabs').addEventListener('click', (event) => {
    const button = event.target.closest('[data-tab]');
    if (!button) return;
    switchTab(button.getAttribute('data-tab'));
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
          setFormMode('edit', eventId);
          switchTab('events');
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
  handleTabNavigation();
  setupEventDelegation();

  const {
    data: { session }
  } = await supabase.auth.getSession();
  updateViewForSession(session);

  supabase.auth.onAuthStateChange((_event, newSession) => {
    updateViewForSession(newSession);
  });
}

initialize();
