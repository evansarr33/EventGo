import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.1';

const SUPABASE_URL = 'https://urltmkpwuqzwgngtuqvl.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVybHRta3B3dXF6d2duZ3R1cXZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjAxOTA0NzAsImV4cCI6MjA3NTc2NjQ3MH0.e4UrgXNxERswchiSPamPuwEnkt77UP1tnDSvW54ubTY';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  },
  global: {
    headers: {
      'x-client-info': 'eventgo-static-html'
    }
  }
});

let eventSchemaPromise = null;
const missingColumns = new Set();
const missingRelations = new Set();

const OPTIONAL_COLUMNS = ['end_date', 'supervision_mode', 'organizer_label'];
const OPTIONAL_RELATIONS = {
  event_itinerary_days: 'event_itinerary_days(id,day_index,title,summary,date)',
  event_transports: 'event_transports(id,key,label,price)',
  pickup_points: 'pickup_points(id,key,label)',
  event_addons: 'event_addons(id,key,label,price)'
};

function isMissingColumnError(error, column) {
  if (!error) return false;
  if (error.code && error.code === '42703') return true;
  const message = String(error.message || error.error || '').toLowerCase();
  return message.includes('column') && message.includes(column.toLowerCase());
}

async function detectEventSchema() {
  try {
    const { error } = await supabase.from('events').select('start_date').limit(1);
    if (error && isMissingColumnError(error, 'start_date')) {
      missingColumns.add('start_date');
      return { useLegacyDate: true, dateColumn: 'date', supportsEndDate: false };
    }
    return { useLegacyDate: false, dateColumn: 'start_date', supportsEndDate: true };
  } catch (error) {
    if (isMissingColumnError(error, 'start_date')) {
      missingColumns.add('start_date');
      return { useLegacyDate: true, dateColumn: 'date', supportsEndDate: false };
    }
    return { useLegacyDate: false, dateColumn: 'start_date', supportsEndDate: true };
  }
}

export async function getEventSchema() {
  if (!eventSchemaPromise) {
    eventSchemaPromise = detectEventSchema();
  }
  return eventSchemaPromise;
}

function buildColumnList(schema, includeRelations) {
  const columns = [
    'id',
    'title',
    'city',
    schema.useLegacyDate ? 'date' : 'start_date',
    'category',
    'image_url',
    'description',
    'min_to_confirm',
    'max_seats',
    'base_price',
    'status'
  ];

  if (!schema.useLegacyDate && !missingColumns.has('end_date')) {
    columns.splice(4, 0, 'end_date');
  }

  if (!missingColumns.has('supervision_mode')) {
    columns.push('supervision_mode');
  }

  if (!missingColumns.has('organizer_label')) {
    columns.push('organizer_label');
  }

  if (!includeRelations) {
    return columns.join(',');
  }

  const relations = Object.entries(OPTIONAL_RELATIONS)
    .filter(([key]) => !missingRelations.has(key))
    .map(([, clause]) => clause);

  return [...columns, ...relations].join(',');
}

export async function getEventQueryParts(options = {}) {
  const { includeRelations = true } = options;
  const schema = await getEventSchema();
  const select = buildColumnList(schema, includeRelations);
  const orderColumn = schema.useLegacyDate ? 'date' : 'start_date';
  const supportsEndDate = !schema.useLegacyDate && !missingColumns.has('end_date');
  return { select, orderColumn, schema: { ...schema, supportsEndDate } };
}

export function handleEventQueryError(error) {
  if (!error) return false;

  let adjusted = false;
  const message = String(error.message || error.error || '').toLowerCase();

  if (isMissingColumnError(error, 'start_date') && !missingColumns.has('start_date')) {
    missingColumns.add('start_date');
    eventSchemaPromise = Promise.resolve({ useLegacyDate: true, dateColumn: 'date', supportsEndDate: false });
    adjusted = true;
  }

  OPTIONAL_COLUMNS.forEach((column) => {
    if (!missingColumns.has(column) && isMissingColumnError(error, column)) {
      missingColumns.add(column);
      adjusted = true;
    }
  });

  Object.keys(OPTIONAL_RELATIONS).forEach((relation) => {
    if (!missingRelations.has(relation) && message.includes(relation.toLowerCase())) {
      missingRelations.add(relation);
      adjusted = true;
    }
  });

  return adjusted;
}

export async function requireAdminSession() {
  const { data } = await supabase.auth.getSession();
  if (data?.session) {
    return data.session;
  }
  throw new Error('Session non authentifiée');
}
