"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

type UserInfo = {
  email: string | null
  name: string | null
  avatarUrl: string | null
}

export default function UserMenu() {
  const supabase = getSupabaseBrowserClient()
  const [user, setUser] = useState<UserInfo | null>(null)

  useEffect(() => {
    let mounted = true
    const refresh = async () => {
      const { data } = await supabase.auth.getUser()
      const u = data.user
      if (!mounted) return
      if (!u) setUser(null)
      else
        setUser({
          email: u.email,
          name:
            (u.user_metadata as any)?.name ||
            (u.user_metadata as any)?.display_name ||
            (u.user_metadata as any)?.username ||
            null,
          avatarUrl: (u.user_metadata as any)?.avatar_url || null,
        })
    }

    void refresh()

    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void refresh()
    })

    const onProfile = (e: Event) => {
      const d = (e as CustomEvent).detail as { avatarUrl?: string; name?: string }
      setUser((prev) => (prev ? { ...prev, ...d } : prev))
    }

    window.addEventListener("profile-updated", onProfile as EventListener)

    return () => {
      mounted = false
      sub?.subscription?.unsubscribe()
      window.removeEventListener("profile-updated", onProfile as EventListener)
    }
  }, [supabase])

  const initials = useMemo(() => {
    if (!user || user.avatarUrl) return null // Don't show fallback if avatar is set

    const name = user.name || user.email || "U"
    const parts = name.split(" ")
    const chars = parts.length >= 2 ? parts[0][0] + parts[1][0] : name[0]
    return chars.toUpperCase()
  }, [user])

  async function signOut() {
    await supabase.auth.signOut()
    window.location.href = "/login"
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link className="text-sm underline" href="/login">
          Log in
        </Link>
        <Link className="text-sm underline" href="/signup">
          Sign up
        </Link>
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-full focus:outline-none focus-visible:ring-2 ring-ring">
        <Avatar className="size-9">
          <AvatarImage src={user.avatarUrl ?? undefined} alt={user.name ?? "User"} />
          {/* Only render fallback if avatar is NOT set */}
          {!user.avatarUrl && initials && <AvatarFallback>{initials}</AvatarFallback>}
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuLabel className="text-pretty">
          <div className="font-medium">{user.name ?? "User"}</div>
          <div className="text-xs text-muted-foreground">{user.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <Link href="/profile">
          <DropdownMenuItem>Profile</DropdownMenuItem>
        </Link>
        <Link href="/settings">
          <DropdownMenuItem>Settings</DropdownMenuItem>
        </Link>
        <Link href="/tickets">
          <DropdownMenuItem>Support Tickets</DropdownMenuItem>
        </Link>
        <Link href="/help/escalation">
          <DropdownMenuItem>Escalation Help</DropdownMenuItem>
        </Link>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={(e) => {
            e.preventDefault()
            void signOut()
          }}
        >
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
