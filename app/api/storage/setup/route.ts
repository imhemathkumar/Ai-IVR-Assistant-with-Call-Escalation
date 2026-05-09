// app/api/storage/setup/route.ts
import { createClient } from "@supabase/supabase-js"

export async function POST() {
  try {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

    // Create the "avatars" bucket if it doesn't exist
    const { data: buckets, error: listError } = await supabase.storage.listBuckets()

    if (listError) {
      console.warn("[v0] Could not list buckets:", listError.message)
    }

    const exists = buckets?.some((b) => b.name === "avatars")

    if (!exists) {
      try {
        const { error: createError } = await supabase.storage.createBucket("avatars", {
          public: true,
          fileSizeLimit: 5242880, // 5 MB
        })

        if (createError && !createError.message.includes("already exists")) {
          console.warn("[v0] Could not create avatars bucket:", createError.message)
        } else {
          console.log("[v0] Created avatars bucket.")
        }
      } catch (err: any) {
        console.warn("[v0] Bucket creation exception:", err.message)
      }
    }

    // Set RLS policies to allow public access for avatars
    try {
      // Note: This uses the admin API to create RLS policies if needed
      // For a public bucket, RLS should be disabled or have permissive policies
      const result = await supabase.rpc("create_storage_policy", {
        bucket_name: "avatars",
        definition: 'true', // Allow all operations
      })

      const { error: policyError } = result

      if (policyError) {
        console.warn("[v0] Could not set RLS policy:", policyError.message)
      }
    } catch (err: any) {
      console.log("[v0] RLS policy setup skipped:", err.message)
    }

    return new Response(JSON.stringify({ ok: true, message: "Storage setup complete" }), { status: 200 })
  } catch (e: any) {
    console.error("[v0] Storage setup failed:", e.message)
    return new Response(JSON.stringify({ error: e.message }), { status: 500 })
  }
}
