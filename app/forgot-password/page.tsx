"use client"

import { useState } from "react"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import AuthShell from "@/components/auth/auth-shell"

export default function ForgotPasswordPage() {
  const supabase = getSupabaseBrowserClient()
  const [email, setEmail] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSendReset() {
    setLoading(true)
    setError(null)
    setMessage(null)
    const redirect = process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || `${window.location.origin}/reset-password`
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect })
    setLoading(false)
    if (error) setError(error.message)
    else setMessage("Password reset email sent.")
  }

  return (
    <AuthShell title="Forgot Password">
      {error ? <p className="text-red-300 text-sm">{error}</p> : null}
      {message ? <p className="text-emerald-300 text-sm">{message}</p> : null}

      <div className="space-y-4">
        <input
          placeholder="Email ID"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-transparent text-white placeholder:text-white/90 border-0 border-b border-white/50 focus:border-white focus:outline-none py-2"
        />

        <button
          onClick={onSendReset}
          disabled={loading}
          className="w-full rounded-md bg-[#0E2A47] hover:bg-[#103058] transition-colors py-3 tracking-wide"
        >
          {loading ? "Sending..." : "SEND RESET EMAIL"}
        </button>

        <div className="text-center text-sm text-white/90">
          <a href="/login" className="underline">
        Back to login
          </a>
        </div>
      </div>
    </AuthShell>
  )
}
