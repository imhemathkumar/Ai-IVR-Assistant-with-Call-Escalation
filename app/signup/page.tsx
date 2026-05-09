"use client"

import { useState } from "react"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import AuthShell from "@/components/auth/auth-shell"
import { Eye, EyeOff } from "lucide-react"

export default function SignupPage() {
  const supabase = getSupabaseBrowserClient()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [username, setUsername] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function onSignup() {
    setLoading(true)
    setError(null)
    setMessage(null)
    const redirect = process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || `${window.location.origin}/chat`
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: redirect, data: { display_name: displayName, username } },
    })
    setLoading(false)
    if (error) setError(error.message)
    else {
      try {
        const authUser = (await supabase.auth.getUser()).data.user
        if (authUser && username) {
          await supabase.from("usernames").upsert({
            username,
            email,
            user_id: authUser.id,
          })
        }
      } catch {}
      setMessage("Check your email to confirm your account.")
    }
  }

  return (
    <AuthShell title="Sign up">
      {error ? <p className="text-red-300 text-sm">{error}</p> : null}
      {message ? <p className="text-emerald-300 text-sm">{message}</p> : null}

      <div className="space-y-4">
        <input
          placeholder="Full Name"
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="w-full bg-transparent text-white placeholder:text-white/90 border-0 border-b border-white/50 focus:border-white focus:outline-none py-2"
        />
        <input
          placeholder="Username"
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full bg-transparent text-white placeholder:text-white/90 border-0 border-b border-white/50 focus:border-white focus:outline-none py-2"
        />
        <input
          placeholder="Email ID"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-transparent text-white placeholder:text-white/90 border-0 border-b border-white/50 focus:border-white focus:outline-none py-2"
        />
        <div className="relative">
          <input
        placeholder="Password"
        type={showPassword ? "text" : "password"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full bg-transparent text-white placeholder:text-white/90 border-0 border-b border-white/50 focus:border-white focus:outline-none py-2 pr-10"
          />
          <button
        type="button"
        className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-white/70"
        onClick={() => setShowPassword((prev) => !prev)}
        tabIndex={-1}
          >
        {showPassword ? (
          <Eye className="h-4 w-4 inline" />
        ) : (
          <EyeOff className="h-4 w-4 inline" />
        )}
          </button>
        </div>
        <button
          onClick={onSignup}
          disabled={loading}
          className="w-full rounded-md bg-[#0E2A47] hover:bg-[#103058] transition-colors py-3 tracking-wide"
        >
          {loading ? "Signing up..." : "CREATE ACCOUNT"}
        </button>

        <div className="text-center text-sm text-white/90">
          Already have an account?{" "}
          <a href="/login" className="underline">
            Log in
          </a>
        </div>
      </div>
    </AuthShell>
  )
}
