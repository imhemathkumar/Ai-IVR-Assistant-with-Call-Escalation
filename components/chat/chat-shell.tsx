"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { SessionSidebar, createNewSession } from "@/components/chat/session-sidebar"
import { ChatWindow } from "@/components/chat/chat-window"

type Session = {
  id: string
  title: string
  createdAt: number
}

export default function ChatShell({ storageKeyPrefix = "" }: { storageKeyPrefix?: string }) {
  const [activeId, setActiveId] = useState<string | null>(null)

  // initialize active session from localStorage, or create one
  useEffect(() => {
    try {
      const SESSIONS_KEY = `${storageKeyPrefix}voicechat:sessions`
      const raw = localStorage.getItem(SESSIONS_KEY)
      if (raw) {
        const sessions: Session[] = JSON.parse(raw)
        if (sessions.length) {
          const sorted = [...sessions].sort((a, b) => b.createdAt - a.createdAt)
          setActiveId(sorted[0].id)
          return
        }
      }
    } catch {}
    const created = createNewSession(storageKeyPrefix)
    setActiveId(created.id)
  }, [storageKeyPrefix])

  function handleCreate() {
    const created = createNewSession(storageKeyPrefix)
    setActiveId(created.id)
  }

  return (
    <div className={cn("flex h-[calc(100svh-4rem)] w-full")}>
      <SessionSidebar
        storageKeyPrefix={storageKeyPrefix}
        activeId={activeId ?? undefined}
        onSelect={(id) => setActiveId(id)}
        onCreate={handleCreate}
      />
      {activeId ? (
        <ChatWindow key={activeId} storageKeyPrefix={storageKeyPrefix} sessionId={activeId} />
      ) : (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Preparing chat…</div>
      )}
    </div>
  )
}
