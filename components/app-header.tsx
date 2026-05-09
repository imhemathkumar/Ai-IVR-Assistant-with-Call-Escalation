"use client"

import Link from "next/link"
import Image from "next/image"
import UserMenu from "@/components/user-menu"
import { useEffect, useState } from "react"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import type { Session } from "@supabase/supabase-js"

export default function AppHeader() {
  const supabase = getSupabaseBrowserClient()
  const [homeHref, setHomeHref] = useState<string>("/")
  const [profileVersion, setProfileVersion] = useState(0)

  useEffect(() => {
    let mounted = true
    if (!supabase) {
      console.warn("[v0] Supabase not available in AppHeader")
      return
    }

    supabase.auth
      .getSession()
      .then(({ data, error }: { data: { session: Session | null } | null; error: any }) => {
        if (!mounted) return
        if (error) {
          console.error("[v0] Failed to get session:", error.message)
          return
        }
        setHomeHref(data?.session ? "/chat" : "/")
      })
      .catch((err: any) => {
        console.error("[v0] Session fetch error:", err)
      })

    const { data: sub } = supabase.auth.onAuthStateChange((_e: any, session: any) => {
      setHomeHref(session ? "/chat" : "/")
    })
    return () => {
      mounted = false
      sub?.subscription?.unsubscribe()
    }
  }, [supabase])

  useEffect(() => {
    const handler = () => setProfileVersion((v: number) => v + 1)
    window.addEventListener("profile-updated", handler as EventListener)
    return () => window.removeEventListener("profile-updated", handler as EventListener)
  }, [])

  return (
    <header className="fixed top-0 inset-x-0 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60 z-50">
      <div className="container mx-auto h-16 flex items-center gap-4 px-4">
        <Link href={homeHref} className="flex items-center gap-2" aria-label="AI Voice Support">
          <Image
            src="/chatbot.jpg"
            alt="AI Voice Support"
            width={24}
            height={24}
            className="opacity-90"
            priority
          />
          <span className="font-semibold tracking-tight text-pretty">AI-Powerwd IVR Assistant</span>
        </Link>

        <div className="ml-auto flex items-center gap-3">
          <UserMenu key={profileVersion} />
        </div>
      </div>
    </header>
  )
}
