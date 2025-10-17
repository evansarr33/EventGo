import { createClient } from "@supabase/supabase-js";

type GenericSupabaseClient = ReturnType<typeof createClient>;

let cachedServiceClient: GenericSupabaseClient | null = null;

export function getSupabaseServiceClient() {
  if (!cachedServiceClient) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceRoleKey) {
      throw new Error("Les identifiants Supabase (URL ou service role key) sont manquants.");
    }

    cachedServiceClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }

  return cachedServiceClient;
}
