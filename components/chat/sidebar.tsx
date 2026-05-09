"use client"

import useSWR from "swr"
import { useEffect, useState } from "react"
import { Plus, Power, Database } from "lucide-react"
import { type ChatSession, createSession, getSessions } from "./session-store"

const fetcher = async (url: string) => {
  try {
    const r = await fetch(url, { cache: "no-store" })
    if (!r.ok) return null
    try {
      return await r.json()
    } catch {
      return null
    }
  } catch {
    return null
  }
}

export default function Sidebar({
  selectedId,
  onSelect,
}: {
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const FLASK_URL = process.env.NEXT_PUBLIC_FLASK_URL || "http://localhost:8000"
  const { data } = useSWR(`${FLASK_URL}/health`, fetcher, { refreshInterval: 5000 })

  useEffect(() => {
    setSessions(getSessions())
  }, [])

  const handleNew = () => {
    const s = createSession()
    setSessions(getSessions())
    onSelect(s.id)
  }

  return (
    <aside className="w-72 shrink-0 bg-[#121529] text-white/90 border-r border-white/10 h-[calc(100dvh-56px)] sticky top-14 flex flex-col">
      <div className="p-3">
        <button
          onClick={handleNew}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#1B1F3B] hover:bg-[#1F2342] py-2.5"
        >
          <Plus size={18} /> New Chat
        </button>
      </div>

      <div className="px-3">
        <div className="rounded-md bg-[#0E1130] border border-white/10 p-3 text-xs space-y-2">
          <div className="flex items-center gap-2">
            <Power size={14} className={data?.ok ? "text-emerald-400" : "text-red-400"} />
            <span>Backend: {data?.ok ? "Connected" : "Offline"}</span>
          </div>
          <div className="flex items-center gap-2">
            <Database size={14} className={data?.dataset ? "text-emerald-400" : "text-yellow-300"} />
            <span>Dataset: {data?.dataset ? "Loaded" : "Not loaded"}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 overflow-y-auto px-2 pb-4 space-y-1">
        {sessions.map((s) => (
          <button
            key={s.id}
            onClick={() => onSelect(s.id)}
            className={`w-full text-left rounded-md px-3 py-2 text-sm hover:bg-white/10 ${
              selectedId === s.id ? "bg-white/15" : ""
            }`}
          >
            <div className="truncate">{s.title}</div>
            <div className="text-[10px] text-white/60">{new Date(s.updatedAt).toLocaleDateString()}</div>
          </button>
        ))}
        {sessions.length === 0 ? (
          <div className="text-xs text-white/70 px-3 py-6">No conversations yet. Start one!</div>
        ) : null}
      </div>
    </aside>
  )
}
