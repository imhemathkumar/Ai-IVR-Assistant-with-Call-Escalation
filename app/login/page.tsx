"use client"

import { useState } from "react"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import AuthShell from "@/components/auth/auth-shell"
import { Eye, EyeOff } from "lucide-react"

export default function LoginPage() {
  const supabase = getSupabaseBrowserClient()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function onLogin() {
    setLoading(true)
    setError(null)
    async function resolveEmailOrUsername(identifier: string) {
      if (identifier.includes("@")) return identifier
      const { data, error } = await supabase.from("usernames").select("email").eq("username", identifier).maybeSingle()
      if (error) throw error
      if (!data?.email) throw new Error("Username not found. Create or set your username in Profile.")
      return data.email as string
    }
    try {
      const resolvedEmail = await resolveEmailOrUsername(email.trim())
      const { error } = await supabase.auth.signInWithPassword({ email: resolvedEmail, password })
      setLoading(false)
      if (error) setError(error.message)
      else window.location.href = "/chat"
    } catch (e: any) {
      setLoading(false)
      setError(e?.message || "Login failed.")
    }
  }

  return (
    <AuthShell title="Log in">
      {error ? <p className="text-red-300 text-sm">{error}</p> : null}
      <div className="space-y-4">
        <input
          placeholder="Email ID or Username"
          type="text"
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

        <div className="flex items-center justify-between text-xs text-white/90">
          <label className="inline-flex items-center gap-2 select-none">
        <input
          type="checkbox"
          className="accent-[#0E2A47]"
          checked={rememberMe}
          onChange={(e) => setRememberMe(e.target.checked)}
        />
        Remember me
          </label>
          <a href="/forgot-password" className="hover:underline">
        Forgot Password?
          </a>
        </div>

        <button
          onClick={onLogin}
          disabled={loading}
          className="w-full rounded-md bg-[#0E2A47] hover:bg-[#103058] transition-colors py-3 tracking-wide"
        >
          {loading ? "Logging in..." : "LOGIN"}
        </button>

        <div className="text-center text-sm text-white/90">
          No account?{" "}
          <a href="/signup" className="underline">
        Sign up
          </a>
        </div>
      </div>
    </AuthShell>
  )
}
