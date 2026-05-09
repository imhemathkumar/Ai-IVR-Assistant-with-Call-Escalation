"use client"

import { createBrowserClient } from "@supabase/ssr"

let browserClient: ReturnType<typeof createBrowserClient> | null = null

export function getSupabaseBrowserClient() {
  if (browserClient) return browserClient

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.warn("[v0] Supabase credentials missing - auth features will be disabled")
    console.warn("[v0] NEXT_PUBLIC_SUPABASE_URL:", supabaseUrl ? "✓" : "✗")
    console.warn("[v0] NEXT_PUBLIC_SUPABASE_ANON_KEY:", supabaseKey ? "✓" : "✗")
    // Return a mock client to prevent errors
    return null as any
  }

  try {
    browserClient = createBrowserClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
      global: {
        headers: {
          "X-Client-Info": "supabase-js-web",
        },
      },
    })
    console.log("[v0] Supabase browser client initialized successfully")
  } catch (error) {
    console.error("[v0] Failed to initialize Supabase client:", error)
    return null as any
  }

  return browserClient
}
