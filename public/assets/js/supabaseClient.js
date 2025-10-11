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

export async function requireAdminSession() {
  const { data } = await supabase.auth.getSession();
  if (data?.session) {
    return data.session;
  }
  throw new Error('Session non authentifiée');
}
