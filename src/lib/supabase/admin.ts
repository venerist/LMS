import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getRequiredSupabaseSecretKey, getServerEnv } from "@/lib/env";

/**
 * Server-only Supabase client with elevated privileges.
 * NEVER import this file in Client Components or expose SUPABASE_SECRET_KEY.
 * Prefer user-scoped clients (src/lib/supabase/server.ts) and RLS whenever possible.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient() must only be called on the server");
  }

  const env = getServerEnv();
  const secretKey = getRequiredSupabaseSecretKey();

  return createSupabaseClient(env.NEXT_PUBLIC_SUPABASE_URL, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
