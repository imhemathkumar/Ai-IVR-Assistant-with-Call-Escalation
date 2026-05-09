"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import { User } from '@supabase/supabase-js'
import ChatShell from "@/components/chat/chat-shell"

export default function ChatPage() {
  const router = useRouter()
  const supabase = getSupabaseBrowserClient()
  const [ready, setReady] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    supabase.auth.getUser().then(({ data }: { data: { user: User | null } }) => {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let on = true
    supabase.auth.getUser().then(({ data }: { data: { user: User | null } }) => {
      if (!on) return
      setUserId(data.user?.id ?? null)
    })
    return () => {
      on = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!ready) {
    return (
      <div className="container mx-auto pt-10">
        <div className="mx-auto max-w-md rounded-xl border bg-background/70 p-6 text-center">Checking session…</div>
      </div>
    )
  }

  return <ChatShell storageKeyPrefix={userId ? `u:${userId}:` : ""} />
}
