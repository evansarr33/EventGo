import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types.generated";

let adminClient: ReturnType<typeof createClient<Database>> | null = null;

export function getSupabaseServiceRoleClient() {
  if (!adminClient) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      throw new Error("Supabase service role credentials are missing");
    }
    adminClient = createClient<Database>(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }
  return adminClient;
}
