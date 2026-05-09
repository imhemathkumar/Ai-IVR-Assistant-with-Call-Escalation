"use client"

import { useEffect, useMemo, useState } from "react"
import { cn, generateUUID } from "@/lib/utils"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { Health } from "@/types" // Declare or import the Health type
import { useAppDialog } from "@/components/ui/app-dialog"

export type ChatSession = {
  id: string
  title: string
  createdAt: number
}

function sessionsKey(prefix: string) {
  return `${prefix}voicechat:sessions`
}

function loadSessions(prefix: string): ChatSession[] {
  try {
    const raw = localStorage.getItem(sessionsKey(prefix))
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveSessions(prefix: string, sessions: ChatSession[]) {
  localStorage.setItem(sessionsKey(prefix), JSON.stringify(sessions))
  try {
    window.dispatchEvent(new Event("voicechat:sessions-changed"))
  } catch {}
}

const SESSIONS_KEY = "voicechat:sessions"
const FLASK_URL = process.env.NEXT_PUBLIC_FLASK_URL || "http://localhost:8000"

export function SessionSidebar({
  storageKeyPrefix = "",
  activeId,
  onSelect,
  onCreate,
}: {
  storageKeyPrefix?: string
  activeId?: string
  onSelect: (id: string) => void
  onCreate: () => void
}) {
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [health, setHealth] = useState<Health>({ backend: "offline", dataset: "unknown" })
  const dialog = useAppDialog()

  useEffect(() => {
    setSessions(loadSessions(storageKeyPrefix))
    const handler = () => setSessions(loadSessions(storageKeyPrefix))
    window.addEventListener("storage", handler)
    window.addEventListener("voicechat:sessions-changed", handler)
    return () => {
      window.removeEventListener("storage", handler)
      window.removeEventListener("voicechat:sessions-changed", handler)
    }
  }, [storageKeyPrefix])

  useEffect(() => {
    let timer: number | undefined

    async function poll() {
      try {
        const res = await fetch(`${FLASK_URL}/health`, { cache: "no-store" })
        if (!res.ok) throw new Error("bad status")
        const json = await res.json().catch(() => ({}))
        setHealth({
          backend: "online",
          dataset:
            json?.datasetReady === true
              ? "ready"
              : json?.dataset === true
                ? "ready"
                : json?.dataset === false
                  ? "missing"
                  : "unknown",
        })
      } catch {
        setHealth({ backend: "offline", dataset: "unknown" })
      }
    }

    void poll()
    timer = window.setInterval(poll, 15000)
    return () => {
      if (timer) window.clearInterval(timer)
    }
  }, [])

  const sorted = useMemo(() => [...sessions].sort((a, b) => b.createdAt - a.createdAt), [sessions])

  return (
    <aside className="flex h-[calc(100dvh-4rem)] w-full flex-col gap-3 border-r bg-background/60 p-3 sm:w-72">
      {/* Connection status */}
      <button className="btn-primary" onClick={onCreate}>
        + New chat
      </button>

      <div className="rounded-lg border bg-background/70 px-3 py-2 text-xs">
        <div className="mb-1 font-medium">Connection</div>
        <div className="flex items-center gap-2">
          <span
            aria-label={health.backend === "online" ? "Backend online" : "Backend offline"}
            className={cn(
              "inline-block size-2 rounded-full",
              health.backend === "online" ? "bg-primary" : "bg-destructive",
            )}
          />
          <span>Backend: {health.backend === "online" ? "Yes" : "No"}</span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span
            aria-label={
              health.dataset === "ready"
                ? "Dataset ready"
                : health.dataset === "missing"
                  ? "Dataset missing"
                  : "Unknown dataset status"
            }
            className={cn(
              "inline-block size-2 rounded-full",
              health.dataset === "ready" ? "bg-primary" : "bg-muted-foreground/50",
            )}
          />
          <span>Dataset: {health.dataset === "ready" ? "Yes" : health.dataset === "missing" ? "No" : "Unknown"}</span>
        </div>
      </div>

      <div className="scrollbar-thin -mr-2 flex-1 overflow-y-auto pr-1">
        {sorted.length === 0 ? (
          <p className="px-2 py-6 text-sm text-muted-foreground">No chats yet. Start a new one.</p>
        ) : (
          <ul className="grid gap-1">
            {sorted.map((s) => (
              <li key={s.id} className="group relative">
                <button
                  className={cn(
                    "w-full truncate rounded-lg px-3 py-2 pr-10 text-left text-sm hover:bg-muted",
                    activeId === s.id ? "bg-muted" : "",
                  )}
                  onClick={() => onSelect(s.id)}
                  title={s.title}
                >
                  {s.title}
                </button>

                {/* Kebab menu visible on hover */}
                <div className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-100">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="pointer-events-auto rounded-md p-1 text-muted-foreground hover:bg-background"
                        aria-label="Chat actions"
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        {/* three dots icon */}
                        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
                          <circle cx="5" cy="12" r="2" />
                          <circle cx="12" cy="12" r="2" />
                          <circle cx="19" cy="12" r="2" />
                        </svg>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="pointer-events-auto">
                      <DropdownMenuItem
                        onClick={async (e) => {
                          e.stopPropagation()
                          const current = s.title || "Untitled"
                          const next = await dialog.prompt({
                            title: "Rename chat",
                            description: "Enter a new name for this chat.",
                            defaultValue: current,
                            okText: "Save",
                            cancelText: "Cancel",
                            validate: (v) => (!v.trim() ? "Name cannot be empty." : null),
                          })
                          if (next && next.trim()) {
                            renameSession(storageKeyPrefix, s.id, next.trim())
                            setSessions(loadSessions(storageKeyPrefix))
                          }
                        }}
                      >
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={async (e) => {
                          e.stopPropagation()
                          const ok = await dialog.confirm({
                            title: "Delete this chat?",
                            description: "This cannot be undone.",
                            okText: "OK",
                            cancelText: "Cancel",
                            danger: true,
                          })
                          if (!ok) return
                          deleteSession(storageKeyPrefix, s.id)
                          const remaining = loadSessions(storageKeyPrefix)
                          setSessions(remaining)
                          if (activeId === s.id) {
                            const next = remaining.sort((a, b) => b.createdAt - a.createdAt)[0]
                            if (next) onSelect(next.id)
                          }
                        }}
                      >
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  )
}

export function createNewSession(prefix = ""): ChatSession {
  const session: ChatSession = {
    id: generateUUID(),
    title: "New chat",
    createdAt: Date.now(),
  }
  const all = loadSessions(prefix)
  all.push(session)
  saveSessions(prefix, all)
  return session
}

export function renameSession(prefix: string, id: string, title: string) {
  const all = loadSessions(prefix)
  const idx = all.findIndex((s) => s.id === id)
  if (idx >= 0) {
    all[idx] = { ...all[idx], title }
    saveSessions(prefix, all)
  }
}

export function deleteSession(prefix: string, id: string) {
  const all = loadSessions(prefix).filter((s) => s.id !== id)
  saveSessions(prefix, all)
}
