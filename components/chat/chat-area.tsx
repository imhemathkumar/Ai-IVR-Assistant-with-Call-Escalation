"use client"

import type React from "react"
import ThinkingBubble from "./thinking-bubble"
import { useEffect, useRef, useState } from "react"
import { Mic, Send } from "lucide-react"
import { type ChatMessage, getMessages, saveMessages, setSessionTitle } from "./session-store"
import { generateUUID } from "@/lib/utils"

export default function ChatArea({
  sessionId,
}: {
  sessionId: string
}) {
  const [input, setInput] = useState("")
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [recording, setRecording] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const FLASK_URL = process.env.NEXT_PUBLIC_FLASK_URL || "http://localhost:8000"

  useEffect(() => {
    setMessages(getMessages(sessionId))
  }, [sessionId])

  useEffect(() => {
    // auto-scroll when messages change
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  const send = async (content: string) => {
    if (!content.trim()) return
    const userMsg: ChatMessage = { id: generateUUID(), role: "user", content, createdAt: Date.now() }
    const next = [...messages, userMsg]
    setMessages(next)
    saveMessages(sessionId, next)
    setSessionTitle(sessionId, content.slice(0, 40))

    const thinkingId = generateUUID()
    const withThinking = [
      ...next,
      { id: thinkingId, role: "assistant", content: "...Thinking", createdAt: Date.now() } as ChatMessage,
    ]
    setMessages(withThinking)
    saveMessages(sessionId, withThinking)

    try {
      let lang = "en-US"
      try {
        const sessionLang = localStorage.getItem(`voicechat:lang:${sessionId}`)
        const globalLang = localStorage.getItem("voicechat:lang:global")
        lang = sessionLang || globalLang || (typeof navigator !== "undefined" ? navigator.language : "") || "en-US"
      } catch {}

      console.log("[v0] Chat sending to backend with language:", lang, "message:", content.substring(0, 50))

      const res = await fetch(`${FLASK_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content,
          language: lang,
          forceReplyLanguage: true,
          datasetOnly: true,  // Force dataset-only responses for chat
        }),
      })
      
      if (!res.ok) {
        throw new Error(`API error: ${res.status}`)
      }

      const data = await res.json()
      
      // Check if response came from dataset, if not show appropriate message
      const responseText = data?.reply || data?.answer || data?.response
      if (!responseText) {
        throw new Error("No response from server")
      }

      console.log("[v0] Chat response received:", responseText.substring(0, 50))

      const bot: ChatMessage = {
        id: thinkingId,
        role: "assistant",
        content: responseText,
        createdAt: Date.now(),
      }
      const final = withThinking.map((m) => (m.id === thinkingId ? bot : m))
      setMessages(final)
      saveMessages(sessionId, final)
    } catch (error) {
      console.error("[v0] Chat error:", error)
      const bot: ChatMessage = {
        id: thinkingId,
        role: "assistant",
        content: "I couldn't find an answer to that question in my knowledge base. Please try asking in a different way or contact support.",
        createdAt: Date.now(),
      }
      const final = withThinking.map((m) => (m.id === thinkingId ? bot : m))
      setMessages(final)
      saveMessages(sessionId, final)
    }
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const val = input
    setInput("")
    send(val)
  }

  // Simple Web Speech API for mic input
  const toggleRecording = () => {
    if (typeof window === "undefined") return
    const w = window as any
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!SR) return alert("SpeechRecognition not supported in this browser.")
    const rec = new SR()
    let lang = "en-US"
    try {
      const sessionLang = localStorage.getItem(`voicechat:lang:${sessionId}`)
      const globalLang = localStorage.getItem("voicechat:lang:global")
      lang = sessionLang || globalLang || (typeof navigator !== "undefined" ? navigator.language : "") || "en-US"
    } catch {}
    rec.lang = lang
    rec.interimResults = false
    rec.maxAlternatives = 1
    rec.onresult = (e: any) => {
      const text = e.results[0][0].transcript
      setInput(text)
    }
    rec.onend = () => setRecording(false)
    setRecording(true)
    rec.start()
  }

  return (
    <main className="flex-1 h-[calc(100dvh-56px)] flex flex-col bg-[#0E1130]">
      <div ref={listRef} className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[70ch] rounded-lg px-4 py-2 text-[15px] leading-6 ${
                m.role === "user" ? "bg-[#2A2F55] text-white" : "bg-white/5 text-white"
              }`}
            >
              {m.role === "assistant" && m.content === "...Thinking" ? (
                <ThinkingBubble className="bg-white/5 text-white ring-white/30 shadow-white/20" />
              ) : (
                m.content
              )}
            </div>
          </div>
        ))}
        {messages.length === 0 ? <div className="text-white/60 text-sm">Start by sending a message.</div> : null}
      </div>

      <form onSubmit={onSubmit} className="border-t border-white/10 p-4">
        <div className="mx-auto max-w-3xl flex items-center gap-3">
          <button
            type="button"
            onClick={toggleRecording}
            className={`p-2 rounded-md ${recording ? "bg-rose-500/80" : "bg-white/10 hover:bg-white/15"} text-white`}
            aria-pressed={recording}
          >
            <Mic size={18} />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your message..."
            className="flex-1 px-4 py-2 rounded-md bg-white/5 text-white placeholder:text-white/60 outline-none"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-md bg-[#4652D9] hover:bg-[#5660ef] text-white inline-flex items-center gap-2"
          >
            <Send size={16} /> Send
          </button>
        </div>
      </form>
    </main>
  )
}
