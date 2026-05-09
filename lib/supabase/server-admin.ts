import { createClient } from "@supabase/supabase-js"

let adminClient: ReturnType<typeof createClient<any, "public", any>> | null = null

export function getSupabaseAdminClient() {
  if (adminClient) return adminClient
  // Prefer server-only env vars; fallback to NEXT_PUBLIC if needed.
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error("Supabase admin env vars missing. Ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.")
  }
  adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return adminClient
}
