"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import { SupportTicketsDashboard } from "@/components/chat/support-tickets-dashboard"

export default function TicketsPage() {
  const router = useRouter()
  const supabase = getSupabaseBrowserClient()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let mounted = true
    supabase.auth.getUser().then(({ data }: { data: { user: any } }) => {
      if (!mounted) return
      if (!data.user) {
        router.replace("/login")
      } else {
        setReady(true)
      }
    })
    return () => {
      mounted = false
    }
  }, [router, supabase.auth])

  if (!ready) {
    return (
      <div className="container mx-auto pt-10">
        <div className="mx-auto max-w-md rounded-xl border bg-background/70 p-6 text-center">Checking session…</div>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-background">
      <SupportTicketsDashboard />
    </main>
  )
}
