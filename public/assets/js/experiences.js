import './site.js';
import { supabase, getEventQueryParts, handleEventQueryError } from './supabaseClient.js';

const catalog = document.querySelector('#experiences-catalog');
const statCount = document.querySelector('#experiences-count');
const statNights = document.querySelector('#night-options');
const statTransports = document.querySelector('#transport-choices');
const mapContainer = document.querySelector('#experiences-map');

const MAP_VIEWBOX = { width: 600, height: 600 };
const MAP_BOUNDS = { minLat: 41, maxLat: 51.2, minLon: -5.5, maxLon: 9.8 };

const cityCoordinates = {
  paris: { lat: 48.8566, lon: 2.3522, label: 'Paris' },
  bordeaux: { lat: 44.8378, lon: -0.5792, label: 'Bordeaux' },
  lyon: { lat: 45.764, lon: 4.8357, label: 'Lyon' },
  marseille: { lat: 43.2965, lon: 5.3698, label: 'Marseille' },
  lille: { lat: 50.6292, lon: 3.0573, label: 'Lille' },
  nantes: { lat: 47.2184, lon: -1.5536, label: 'Nantes' },
  toulouse: { lat: 43.6047, lon: 1.4442, label: 'Toulouse' },
  rennes: { lat: 48.1173, lon: -1.6778, label: 'Rennes' },
  nice: { lat: 43.7102, lon: 7.262, label: 'Nice' },
  montpellier: { lat: 43.6108, lon: 3.8767, label: 'Montpellier' },
  strasbourg: { lat: 48.5734, lon: 7.7521, label: 'Strasbourg' },
  dijon: { lat: 47.322, lon: 5.0415, label: 'Dijon' },
  biarritz: { lat: 43.4832, lon: -1.5586, label: 'Biarritz' },
  bayonne: { lat: 43.4929, lon: -1.4748, label: 'Bayonne' },
  pau: { lat: 43.2951, lon: -0.3708, label: 'Pau' },
  limoges: { lat: 45.8336, lon: 1.2611, label: 'Limoges' },
  poitiers: { lat: 46.5802, lon: 0.3404, label: 'Poitiers' },
  clermontferrand: { lat: 45.7772, lon: 3.087, label: 'Clermont-Ferrand' },
  stjeanluz: { lat: 43.3895, lon: -1.6596, label: 'Saint-Jean-de-Luz' },
  larochelle: { lat: 46.1603, lon: -1.1511, label: 'La Rochelle' },
  tours: { lat: 47.3941, lon: 0.6848, label: 'Tours' },
  brest: { lat: 48.3904, lon: -4.4861, label: 'Brest' },
  angers: { lat: 47.4784, lon: -0.5632, label: 'Angers' },
  avignon: { lat: 43.9493, lon: 4.8055, label: 'Avignon' },
  perpignan: { lat: 42.6887, lon: 2.8948, label: 'Perpignan' },
  cannes: { lat: 43.5528, lon: 7.0174, label: 'Cannes' },
  bayonneaeroport: { lat: 43.468, lon: -1.523, label: 'Aéroport Biarritz-Pays Basque' },
  carcassonne: { lat: 43.2121, lon: 2.3537, label: 'Carcassonne' },
  toulon: { lat: 43.1242, lon: 5.928, label: 'Toulon' },
  amiens: { lat: 49.8941, lon: 2.2958, label: 'Amiens' },
  reims: { lat: 49.2583, lon: 4.0317, label: 'Reims' },
  rouen: { lat: 49.4432, lon: 1.0993, label: 'Rouen' },
  grenoble: { lat: 45.1885, lon: 5.7245, label: 'Grenoble' },
  metz: { lat: 49.1193, lon: 6.1757, label: 'Metz' },
  nancy: { lat: 48.6921, lon: 6.1844, label: 'Nancy' },
  stetienne: { lat: 45.4397, lon: 4.3872, label: 'Saint-Étienne' },
  bruxelles: { lat: 50.8503, lon: 4.3517, label: 'Bruxelles' },
  madrid: { lat: 40.4168, lon: -3.7038, label: 'Madrid' }
};

const cityAliases = {
  clermont: 'clermontferrand',
  clermontferand: 'clermontferrand',
  clermontferrand: 'clermontferrand',
  laroche: 'larochelle',
  larochelle: 'larochelle',
  stjeandeluz: 'stjeanluz',
  saintjeandeluz: 'stjeanluz',
  saintjeanluz: 'stjeanluz',
  stjeanluz: 'stjeanluz',
  aixenprovence: 'marseille',
  aixprovence: 'marseille',
  antibes: 'cannes',
  monaco: 'nice',
  saintetienne: 'stetienne',
  stetienne: 'stetienne'
};

const filters = {
  category: 'all',
  duration: 'all',
  keyword: ''
};

let events = [];
let loading = true;
let errorMessage = '';

const SVG_NS = 'http://www.w3.org/2000/svg';

function slugify(text) {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

function stripDiacritics(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeCityName(value) {
  if (!value) return null;
  const base = value.toString().split(/[,(]/)[0];
  const sanitized = stripDiacritics(base.toLowerCase())
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '');
  if (!sanitized) return null;
  let normalized = sanitized;
  normalized = normalized.replace(/^saintes/, 'stes');
  normalized = normalized.replace(/^sainte/, 'ste');
  normalized = normalized.replace(/^saint/, 'st');
  return cityAliases[normalized] || normalized;
}

function getCityCoordinate(city) {
  const normalized = normalizeCityName(city);
  if (!normalized) return null;
  const coordinate = cityCoordinates[normalized];
  if (coordinate) return coordinate;
  return null;
}

function projectToMap(lat, lon) {
  const clampedLon = Math.min(Math.max(lon, MAP_BOUNDS.minLon), MAP_BOUNDS.maxLon);
  const clampedLat = Math.min(Math.max(lat, MAP_BOUNDS.minLat), MAP_BOUNDS.maxLat);
  const x = ((clampedLon - MAP_BOUNDS.minLon) / (MAP_BOUNDS.maxLon - MAP_BOUNDS.minLon)) * MAP_VIEWBOX.width;
  const y = ((MAP_BOUNDS.maxLat - clampedLat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * MAP_VIEWBOX.height;
  return { x, y };
}

function createMapSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${MAP_VIEWBOX.width} ${MAP_VIEWBOX.height}`);
  svg.classList.add('france-map');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Carte des départs EventGo');

  const defs = document.createElementNS(SVG_NS, 'defs');
  const gradient = document.createElementNS(SVG_NS, 'linearGradient');
  gradient.setAttribute('id', 'franceGradient');
  gradient.setAttribute('x1', '0%');
  gradient.setAttribute('y1', '0%');
  gradient.setAttribute('x2', '100%');
  gradient.setAttribute('y2', '100%');

  const stop1 = document.createElementNS(SVG_NS, 'stop');
  stop1.setAttribute('offset', '0%');
  stop1.setAttribute('stop-color', '#1d4ed8');
  stop1.setAttribute('stop-opacity', '0.85');
  const stop2 = document.createElementNS(SVG_NS, 'stop');
  stop2.setAttribute('offset', '100%');
  stop2.setAttribute('stop-color', '#22d3ee');
  stop2.setAttribute('stop-opacity', '0.75');

  gradient.appendChild(stop1);
  gradient.appendChild(stop2);
  defs.appendChild(gradient);
  svg.appendChild(defs);

  const outlinePathData =
    'M300 50 L410 110 L520 200 L560 280 L520 360 L540 440 L460 560 L320 520 L200 560 L130 490 L70 350 L80 230 L150 140 L230 80 Z';
  const outline = document.createElementNS(SVG_NS, 'path');
  outline.setAttribute('d', outlinePathData);
  outline.classList.add('france-map__outline');
  svg.appendChild(outline);

  const markersGroup = document.createElementNS(SVG_NS, 'g');
  svg.appendChild(markersGroup);

  return { svg, markersGroup };
}

function renderMapMarkers(collection) {
  if (!mapContainer) return;
  if (!collection.length) {
    const empty = document.createElement('p');
    empty.className = 'map-empty';
    empty.textContent = 'Ajoutez des expériences pour voir apparaître vos points de départ.';
    mapContainer.appendChild(empty);
    return;
  }

  const aggregated = collection.reduce((acc, event) => {
    const coordinate = getCityCoordinate(event.city);
    if (!coordinate) return acc;
    const key = coordinate.label || event.city;
    if (!acc[key]) {
      const point = projectToMap(coordinate.lat, coordinate.lon);
      acc[key] = {
        ...coordinate,
        x: point.x,
        y: point.y,
        count: 0,
        events: []
      };
    }
    acc[key].count += 1;
    acc[key].events.push(event.title);
    return acc;
  }, {});

  const points = Object.values(aggregated);
  if (points.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'map-empty';
    empty.textContent = 'Renseignez les villes de départ pour activer la carte dynamique.';
    mapContainer.appendChild(empty);
    return;
  }

  const { svg, markersGroup } = createMapSvg();

  points.forEach((point) => {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('transform', `translate(${point.x.toFixed(2)}, ${point.y.toFixed(2)})`);

    const pulse = document.createElementNS(SVG_NS, 'circle');
    pulse.setAttribute('r', '22');
    pulse.classList.add('map-marker__pulse');

    const radius = 12 + Math.min(Math.max(point.count - 1, 0), 4) * 3;
    const marker = document.createElementNS(SVG_NS, 'circle');
    marker.setAttribute('r', String(radius));
    marker.classList.add('map-marker');

    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('y', '4');
    label.classList.add('map-marker__count');
    label.textContent = String(point.count);

    const title = document.createElementNS(SVG_NS, 'title');
    const displayed = point.events.slice(0, 4).join(' • ');
    let tooltip = `${point.label} — ${point.count} expérience${point.count > 1 ? 's' : ''}`;
    if (displayed) {
      tooltip += `\n${displayed}`;
    }
    if (point.events.length > 4) {
      tooltip += `\n+ ${point.events.length - 4} autre(s)`;
    }
    title.textContent = tooltip;

    group.appendChild(pulse);
    group.appendChild(marker);
    group.appendChild(label);
    group.appendChild(title);
    markersGroup.appendChild(group);
  });

  mapContainer.appendChild(svg);
}

function renderMapView(collection) {
  if (!mapContainer) return;
  mapContainer.innerHTML = '';

  if (loading) {
    const loadingEl = document.createElement('p');
    loadingEl.className = 'map-empty';
    loadingEl.textContent = 'Chargement de la carte des départs…';
    mapContainer.appendChild(loadingEl);
    return;
  }

  if (errorMessage) {
    const errorEl = document.createElement('p');
    errorEl.className = 'map-empty';
    errorEl.textContent = 'Carte indisponible pour le moment. Réessayez dans quelques instants.';
    mapContainer.appendChild(errorEl);
    return;
  }

  renderMapMarkers(collection);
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
      <span style="font-size: 0.85rem; color: var(--text-muted);">${totalRegistrations} pré-inscrits gérés en temps réel</span>
    </div>
  `;

  return card;
}

function renderCatalog() {
  if (!catalog) return;
  catalog.innerHTML = '';
  renderMapView(events);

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
