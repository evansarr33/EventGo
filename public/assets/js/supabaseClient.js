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

function isMissingColumnError(error, column) {
  if (!error) return false;
  if (error.code && error.code === '42703') return true;
  const message = String(error.message || '').toLowerCase();
  return message.includes('column') && message.includes(column.toLowerCase());
}

async function detectEventSchema() {
  try {
    const { error } = await supabase.from('events').select('start_date').limit(1);
    if (error && isMissingColumnError(error, 'start_date')) {
      return { useLegacyDate: true, dateColumn: 'date', supportsEndDate: false };
    }
    return { useLegacyDate: false, dateColumn: 'start_date', supportsEndDate: true };
  } catch (error) {
    if (isMissingColumnError(error, 'start_date')) {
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

const EVENT_RELATION_SELECT =
  ',event_itinerary_days(id,day_index,title,summary,date),event_transports(id,key,label,price),pickup_points(id,key,label),event_addons(id,key,label,price)';

export async function getEventQueryParts(options = {}) {
  const { includeRelations = true } = options;
  const schema = await getEventSchema();
  const baseColumns = schema.useLegacyDate
    ? 'id,title,city,date,category,image_url,description,min_to_confirm,max_seats,base_price,status,supervision_mode,organizer_label'
    : 'id,title,city,start_date,end_date,category,image_url,description,min_to_confirm,max_seats,base_price,status,supervision_mode,organizer_label';
  const select = includeRelations ? `${baseColumns}${EVENT_RELATION_SELECT}` : baseColumns;
  const orderColumn = schema.useLegacyDate ? 'date' : 'start_date';
  return { select, orderColumn, schema };
}

export async function requireAdminSession() {
  const { data } = await supabase.auth.getSession();
  if (data?.session) {
    return data.session;
  }
  throw new Error('Session non authentifiée');
}
