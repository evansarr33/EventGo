import './site.js';
import { supabase, getEventQueryParts, handleEventQueryError } from './supabaseClient.js';

const catalog = document.querySelector('#experiences-catalog');
const statCount = document.querySelector('#experiences-count');
const statNights = document.querySelector('#night-options');
const statTransports = document.querySelector('#transport-choices');

const filters = {
  category: 'all',
  duration: 'all',
  keyword: ''
};

let events = [];
let loading = true;
let errorMessage = '';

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

function supervisionLabel(mode) {
  if (mode === 'autonomie') return 'En autonomie';
  return 'Accompagné EventGo';
}

function normalizeEvent(raw) {
  const transports = Array.isArray(raw.event_transports)
    ? raw.event_transports.map((item) => ({ key: item.key, label: item.label, price: Number(item.price || 0) }))
    : [];
  const pickupPoints = Array.isArray(raw.pickup_points)
    ? raw.pickup_points.map((item) => ({ key: item.key, label: item.label }))
    : [];
  const rawAddons = Array.isArray(raw.event_addons) ? raw.event_addons : [];
  const nights = rawAddons.filter((item) => item.key?.startsWith('night-')).map(parseNight);
  const addons = rawAddons
    .filter((item) => !item.key?.startsWith('night-'))
    .map((item) => ({ key: item.key || slugify(item.label), label: item.label, price: Number(item.price || 0) }));

  let startDate = raw.start_date || raw.date || null;
  let endDate = raw.end_date || startDate;
  if (nights.length) {
    const latestNight = nights
      .map((night) => night.date)
      .filter(Boolean)
      .sort()
      .pop();
    if (latestNight) {
      const dateObj = new Date(`${latestNight}T00:00`);
      dateObj.setDate(dateObj.getDate() + 1);
      endDate = dateObj.toISOString().slice(0, 10);
    }
    const earliestNight = nights
      .map((night) => night.date)
      .filter(Boolean)
      .sort()
      .shift();
    if (!startDate && earliestNight) {
      startDate = earliestNight;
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
    description: raw.description || 'Les détails seront communiqués prochainement.',
    minToConfirm: raw.min_to_confirm,
    maxSeats: raw.max_seats,
    basePrice: Number(raw.base_price || 0),
    status: raw.status,
    supervisionMode: raw.supervision_mode || 'accompagne',
    organizerLabel: raw.organizer_label || 'EventGo',
    transports,
    pickupPoints,
    nights,
    addons,
    stats: { pending: 0, invited_to_pay: 0, paid: 0, cancelled: 0, total: 0 }
  };
}

function getDurationType(event) {
  if (!event.startDate) return 'day';
  const start = parseDateValue(event.startDate);
  const end = parseDateValue(event.endDate || event.startDate);
  const diff = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24))); // days difference
  if (diff <= 1) return 'day';
  if (diff <= 3) return 'weekend';
  return 'long';
}

function parseDateValue(value) {
  if (!value) return null;
  const stringValue = value.toString();
  const iso = stringValue.includes('T') ? stringValue : `${stringValue}T00:00`;
  return new Date(iso);
}

function formatRange(event) {
  if (!event.startDate) return 'Dates à confirmer';
  const toDate = (value) => (value && value.includes('T') ? new Date(value) : new Date(`${value}T00:00`));
  if (!event.endDate || event.endDate === event.startDate) {
    return toDate(event.startDate).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long'
    });
  }
  const startDate = toDate(event.startDate);
  const endDate = toDate(event.endDate);
  const sameMonth = startDate.getMonth() === endDate.getMonth();
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const startOptions = { day: '2-digit', month: sameMonth ? undefined : 'long', year: sameYear ? undefined : 'numeric' };
  return `Du ${startDate.toLocaleDateString('fr-FR', startOptions)} au ${endDate.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  })}`;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));
}

function updateStats(collection) {
  const totalExperiences = collection.length;
  const totalNights = collection.reduce((acc, event) => acc + event.nights.length, 0);
  const transportSet = new Set();
  collection.forEach((event) => event.transports.forEach((transport) => transportSet.add(transport.key)));

  if (statCount) statCount.textContent = String(totalExperiences);
  if (statNights) statNights.textContent = String(totalNights);
  if (statTransports) statTransports.textContent = String(transportSet.size);
}

function filteredEvents() {
  return events.filter((event) => {
    const matchCategory = filters.category === 'all' || event.category === filters.category;
    const matchDuration = filters.duration === 'all' || event.duration === filters.duration;
    const keyword = filters.keyword.trim().toLowerCase();
    const matchKeyword =
      keyword.length === 0 ||
      event.title.toLowerCase().includes(keyword) ||
      event.city.toLowerCase().includes(keyword) ||
      event.description.toLowerCase().includes(keyword);
    return matchCategory && matchDuration && matchKeyword;
  });
}

function renderExperienceCard(event) {
  const card = document.createElement('article');
  card.className = 'experience-card';
  const totalRegistrations = event.stats.total || 0;
  const progress = event.minToConfirm ? Math.min(100, Math.round((totalRegistrations / event.minToConfirm) * 100)) : 0;
  const remaining = Math.max(event.maxSeats - totalRegistrations, 0);

  const transportLabels = event.transports.map((item) => item.label).join(' · ');
  const nightsLabels = event.nights.map((night) => night.label);
  const addonLabels = event.addons.map((addon) => addon.label);

  const tags = [supervisionLabel(event.supervisionMode), event.category, `Min ${event.minToConfirm}`, `${remaining} places restantes`];
  if (nightsLabels.length) tags.push(`${nightsLabels.length} nuitée(s)`);

  card.innerHTML = `
    <div class="experience-card__header">
      <div>
        <h3>${event.title}</h3>
        <p style="margin: 0; color: var(--text-muted);">${event.city} · ${formatRange(event)} · ${event.organizerLabel}</p>
      </div>
      <div class="experience-card__kpis">
        <span>À partir de ${formatCurrency(event.basePrice)}</span>
        <span>${progress}% du seuil</span>
      </div>
    </div>
    <p style="margin: 0; color: var(--text-muted);">${event.description}</p>
    <div class="experience-card__tags">
      ${tags.map((tag) => `<span class="experience-tag">${tag}</span>`).join('')}
    </div>
    <div style="display: grid; gap: 0.6rem;">
      ${transportLabels ? `<div style="font-size: 0.9rem; color: var(--text-muted);"><strong>Transports :</strong> ${transportLabels}</div>` : ''}
      ${nightsLabels.length ? `<div style="font-size: 0.9rem; color: var(--text-muted);"><strong>Nuitées :</strong> ${nightsLabels.join(', ')}</div>` : ''}
      ${addonLabels.length ? `<div style="font-size: 0.9rem; color: var(--text-muted);"><strong>Add-ons :</strong> ${addonLabels.join(', ')}</div>` : ''}
    </div>
    <div style="display: flex; flex-wrap: wrap; gap: 0.8rem; align-items: center;">
      <a class="button" style="text-decoration: none;" href="/pre-inscription.html?event=${event.id}">Pré-inscrire mon groupe</a>
      <span style="font-size: 0.85rem; color: var(--text-muted);">${totalRegistrations} pré-inscrits suivis en temps réel</span>
    </div>
  `;

  return card;
}

function renderCatalog() {
  if (!catalog) return;
  catalog.innerHTML = '';

  if (loading) {
    const loadingEl = document.createElement('div');
    loadingEl.className = 'alert warning';
    loadingEl.textContent = 'Chargement des expériences en cours…';
    catalog.appendChild(loadingEl);
    return;
  }

  if (errorMessage) {
    const errorEl = document.createElement('div');
    errorEl.className = 'alert danger';
    errorEl.textContent = errorMessage;
    catalog.appendChild(errorEl);
    return;
  }

  const filtered = filteredEvents();
  updateStats(filtered);
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'alert warning';
    empty.textContent = "Aucune expérience ne correspond à vos critères pour le moment.";
    catalog.appendChild(empty);
    return;
  }

  filtered.forEach((event) => {
    catalog.appendChild(renderExperienceCard(event));
  });
}

function setupFilters() {
  const categorySelect = document.querySelector('#xp-category');
  const durationSelect = document.querySelector('#xp-duration');
  const keywordInput = document.querySelector('#xp-keyword');

  categorySelect?.addEventListener('change', (event) => {
    filters.category = event.target.value;
    renderCatalog();
  });

  durationSelect?.addEventListener('change', (event) => {
    filters.duration = event.target.value;
    renderCatalog();
  });

  keywordInput?.addEventListener('input', (event) => {
    filters.keyword = event.target.value;
    renderCatalog();
  });
}

async function fetchEvents(attempt = 0) {
  loading = true;
  errorMessage = '';
  renderCatalog();

  const { select, orderColumn } = await getEventQueryParts();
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
    errorMessage = "Impossible de récupérer les expériences.";
    loading = false;
    renderCatalog();
    return;
  }

  const normalized = Array.isArray(data) ? data.map(normalizeEvent) : [];
  normalized.sort((a, b) => {
    const aDate = parseDateValue(a.startDate || '');
    const bDate = parseDateValue(b.startDate || '');
    const aTime = aDate ? aDate.getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = bDate ? bDate.getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });
  const eventIds = normalized.map((event) => event.id);
  let statsByEvent = {};

  if (eventIds.length) {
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

  events = normalized.map((event) => ({
    ...event,
    stats: statsByEvent[event.id]
      ? {
          pending: statsByEvent[event.id].pending || 0,
          invited_to_pay: statsByEvent[event.id].invited_to_pay || 0,
          paid: statsByEvent[event.id].paid || 0,
          cancelled: statsByEvent[event.id].cancelled || 0,
          total: statsByEvent[event.id].total || 0
        }
      : event.stats,
    duration: getDurationType(event)
  }));

  loading = false;
  renderCatalog();
}

setupFilters();
fetchEvents();
