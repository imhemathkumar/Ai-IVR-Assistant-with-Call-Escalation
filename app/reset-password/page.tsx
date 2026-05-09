"use client"

import { useState } from "react"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import Link from "next/link"

export default function ResetPasswordPage() {
  const supabase = getSupabaseBrowserClient()
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onUpdate() {
    setLoading(true)
    setError(null)
    setMessage(null)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (error) setError(error.message)
    else setMessage("Your password has been updated. You can now log in.")
  }

  return (
    <main className="container mx-auto p-4 max-w-md">
      <h1 className="text-2xl font-semibold mb-4 text-pretty">Reset Password</h1>
      {error ? <p className="text-destructive mb-3">{error}</p> : null}
      {message ? <p className="text-green-600 mb-3">{message}</p> : null}
      <div className="grid gap-3">
        <Input
          placeholder="New password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button onClick={onUpdate} disabled={loading}>
          {loading ? "Updating..." : "Update password"}
        </Button>
      </div>
      <div className="mt-4 text-sm">
        <Link href="/login" className="underline">
          Back to login
        </Link>
      </div>
    </main>
  )
}
