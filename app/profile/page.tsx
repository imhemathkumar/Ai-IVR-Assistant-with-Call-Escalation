"use client"

import { useEffect, useMemo, useState } from "react"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function ProfilePage() {
  const supabase = getSupabaseBrowserClient()

  const [email, setEmail] = useState<string>("")
  const [firstName, setFirstName] = useState<string>("")
  const [lastName, setLastName] = useState<string>("")
  const [username, setUsername] = useState<string>("")
  const [phone, setPhone] = useState<string>("")
  const [website, setWebsite] = useState<string>("")
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string>("")

  useEffect(() => {
    if (!supabase) {
      console.warn("[v0] Supabase not available in ProfilePage")
      setStatus("Authentication service unavailable. Please check your connection.")
      return
    }

    let mounted = true

    interface UserMetadata {
      first_name?: string
      last_name?: string
      lastName?: string
      username?: string
      phone?: string
      website?: string
    }

    interface GetUserResponse {
      data: {
      user: {
        email?: string
        user_metadata?: UserMetadata
      } | null
      }
    }

    supabase.auth
      .getUser()
      .then((res: GetUserResponse) => {
      if (!mounted) return

      const user = res.data.user
      if (user) {
        setEmail(user.email || "")

        const meta = (user.user_metadata as UserMetadata) || {}

        setFirstName(meta.first_name || "")
        setLastName(meta.last_name || meta.lastName || "")
        setUsername(meta.username || "")
        setPhone(meta.phone || "")
        setWebsite(meta.website || "")
      }
      })
      .catch((err: Error) => {
      console.error("[v0] Failed to get user:", err)
      setStatus("Failed to load profile. Please refresh the page.")
      })

    return () => {
      mounted = false
    }
  }, [supabase])

  const displayName = useMemo(
    () => [firstName, lastName].filter(Boolean).join(" ").trim() || username || email.split("@")[0],
    [firstName, lastName, username, email],
  )

  async function onSave() {
    if (!supabase) {
      setStatus("Authentication service unavailable.")
      return
    }

    setSaving(true)
    setStatus("")
    const { error } = await supabase.auth.updateUser({
      data: {
        first_name: firstName,
        last_name: lastName,
        display_name: displayName,
        username,
        phone,
        website,
      },
    })
    if (error) {
      setStatus(error.message)
      setSaving(false)
      return
    }

    try {
      const userRes = await supabase.auth.getUser()
      const u = userRes.data.user
      if (u && username) {
        await supabase.from("usernames").upsert({ username, email: u.email, user_id: u.id })
        await supabase.from("usernames").delete().eq("user_id", u.id).neq("username", username)
      }
    } catch {}
    setSaving(false)
    setStatus("Changes saved.")
    window.dispatchEvent(new CustomEvent("profile-updated", { detail: { name: displayName } }))
  }

  return (
    <main className="mx-auto w-full max-w-2xl py-8">
      <section className="px-4">
        <h1 className="text-3xl font-semibold mb-8">Profile</h1>
        
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-medium mb-4">Personal Details</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input placeholder="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              <Input placeholder="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
              <Input placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} />
              <Input placeholder="Mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <Input
                className="md:col-span-2"
                placeholder="Email"
                value={email}
                disabled
              />
              <Input
                className="md:col-span-2"
                placeholder="Website URL"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>
          </div>

          {status && <p className="text-sm text-muted-foreground">{status}</p>}

          <Button onClick={onSave} disabled={saving} className="w-full">
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </section>
    </main>
  )
}
