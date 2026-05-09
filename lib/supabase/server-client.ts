import { cookies } from "next/headers"
import { createServerClient } from "@supabase/ssr"

export async function getServerSupabase() {
  const cookieStore = await cookies()

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.warn("[v0] Supabase credentials missing on server")
    throw new Error("Supabase configuration missing")
  }

  try {
    return createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        get: (name) => {
          try {
            return cookieStore.get(name)?.value
          } catch (error) {
            console.warn("[v0] Failed to get cookie:", name, error)
            return undefined
          }
        },
        set: (name, value, options) => {
          try {
            // Only set if value is defined and not too large
            if (value && value.length < 4000) {
              cookieStore.set({ name, value, ...options })
            } else if (value && value.length >= 4000) {
              console.warn(`[v0] Cookie ${name} is too large (${value.length} bytes), skipping`)
            }
          } catch (error) {
            console.warn("[v0] Failed to set cookie:", name, error)
          }
        },
        remove: (name, options) => {
          try {
            cookieStore.set({ name, value: "", ...options, maxAge: 0 })
          } catch (error) {
            console.warn("[v0] Failed to remove cookie:", name, error)
          }
        },
      },
    })
  } catch (error) {
    console.error("[v0] Failed to create server Supabase client:", error)
    throw error
  }
}
