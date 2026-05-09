"use client"

import { useEffect, useRef, useState } from "react"
import { renameSession } from "./session-sidebar"
import dynamic from "next/dynamic"
import ThinkingBubble from "./thinking-bubble"
import ContextDisplay from "./context-display"
import InteractionGuide from "./interaction-guide"

// Lazy-load voice chat to avoid SSR issues with window/speech
const VoiceChat = dynamic(() => import("@/components/chat/voice-chat").then((m) => m.default || (m as any)), {
  ssr: false,
})

type Message = { id: string; role: "user" | "assistant"; content: string; language?: string }
const storeKey = (prefix: string, sessionId: string) => `${prefix}voicechat:messages:${sessionId}`
const FLASK_URL = process.env.NEXT_PUBLIC_FLASK_URL || "http://localhost:8000"

export function ChatWindow({
  sessionId,
  storageKeyPrefix = "",
}: {
  sessionId: string
  storageKeyPrefix?: string
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [flowType, setFlowType] = useState<string | undefined>()
  const endRef = useRef<HTMLDivElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const langRef = useRef<string>("en-US")

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const currentAudioUrlRef = useRef<string | null>(null)

  /*  
  =============================================================
      Language Setup
  =============================================================
  */
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`${storageKeyPrefix}voicechat:lang:${sessionId}`)
      langRef.current = saved || navigator.language || "en-US"
    } catch {
      langRef.current = "en-US"
    }
  }, [sessionId, storageKeyPrefix])

  /*  
  =============================================================
      Cleanup on Unmount
  =============================================================
  */
  useEffect(() => {
    return () => {
      try {
        audioRef.current?.pause()
      } catch {}
      try {
        if (currentAudioUrlRef.current) {
          URL.revokeObjectURL(currentAudioUrlRef.current)
          currentAudioUrlRef.current = null
        }
      } catch {}
      try {
        if ("speechSynthesis" in window) window.speechSynthesis.cancel()
      } catch {}
      setSpeakingId(null)
    }
  }, [])

  /*  
  =============================================================
      Load Stored Messages
  =============================================================
  */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeKey(storageKeyPrefix, sessionId))
      setMessages(raw ? JSON.parse(raw) : [])
    } catch {
      setMessages([])
    }
  }, [sessionId, storageKeyPrefix])

  /*  
  =============================================================
      Persist Messages + Auto-Scroll + Rename Session
  =============================================================
  */
  useEffect(() => {
    if (messages.length) {
      localStorage.setItem(storeKey(storageKeyPrefix, sessionId), JSON.stringify(messages))

      const firstUser = messages.find((m) => m.role === "user")
      if (firstUser) renameSession(storageKeyPrefix, sessionId, firstUser.content.slice(0, 40))

      scrollToBottom({ force: true })
    }
  }, [messages, sessionId, storageKeyPrefix])

  /*  
  =============================================================
      Scroll Observer
  =============================================================
  */
  function scrollToBottom(opts?: { force?: boolean }) {
    requestAnimationFrame(() => {
      const el = containerRef.current
      if (!el) return

      const distance = el.scrollHeight - el.scrollTop - el.clientHeight
      const nearBottom = distance < 80
      if (opts?.force || nearBottom) {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
      }
    })
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const obs = new MutationObserver(() => scrollToBottom({ force: true }))
    obs.observe(container, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [])

  /*  
  =============================================================
      TTS Language Mapper
  =============================================================
  */
  function toTtsLang(l: string) {
    const ll = (l || "en").toLowerCase()
    if (ll.includes("hi")) return "hi"
    if (ll.includes("te")) return "te"
    if (ll.includes("ta")) return "ta"
    return "en"
  }

  /*  
  =============================================================
      PLAY / STOP MESSAGE AUDIO
  =============================================================
  */
  async function toggleSpeak(msg: Message) {
    const lang = msg.language || langRef.current || "en-US"

    // Stop if already speaking this message
    if (speakingId === msg.id) {
      try {
        audioRef.current?.pause()
      } catch {}
      try {
        if (currentAudioUrlRef.current) {
          URL.revokeObjectURL(currentAudioUrlRef.current)
          currentAudioUrlRef.current = null
        }
      } catch {}
      try {
        if ("speechSynthesis" in window) window.speechSynthesis.cancel()
      } catch {}
      setSpeakingId(null)
      return
    }

    // Stop any previous speech
    try {
      audioRef.current?.pause()
      if (currentAudioUrlRef.current) {
        URL.revokeObjectURL(currentAudioUrlRef.current)
        currentAudioUrlRef.current = null
      }
      if ("speechSynthesis" in window) window.speechSynthesis.cancel()
    } catch {}

    /*  
    =============================================================
        Try Flask TTS first
    =============================================================
    */
    try {
      const res = await fetch(`${FLASK_URL}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: msg.content, language: toTtsLang(lang) }),
      })

      if (res.status === 204) throw new Error("Unsupported TTS lang")
      if (!res.ok) throw new Error("TTS failed")

      const buf = await res.arrayBuffer()
      if (!buf.byteLength) throw new Error("Empty TTS audio")

      const contentType = res.headers.get("Content-Type") || "audio/mpeg"
      const blob = new Blob([buf], { type: contentType })
      const url = URL.createObjectURL(blob)

      // Play audio
      if (!audioRef.current) audioRef.current = new Audio()
      else audioRef.current.pause()

      if (currentAudioUrlRef.current) URL.revokeObjectURL(currentAudioUrlRef.current)
      audioRef.current.src = url
      currentAudioUrlRef.current = url

      setSpeakingId(msg.id)

      audioRef.current.onerror = (e) => {
        console.warn("[v0] Audio element error - fallback to browser TTS:", e)
        try {
          if (currentAudioUrlRef.current) URL.revokeObjectURL(currentAudioUrlRef.current)
        } catch {}
        currentAudioUrlRef.current = null
        setSpeakingId(null)

        // Fallback to browser TTS
        if ("speechSynthesis" in window) {
          const utter = new SpeechSynthesisUtterance(msg.content)
          utter.lang = lang
          utter.rate = 1
          utter.onend = () => setSpeakingId(null)
          setSpeakingId(msg.id)
          window.speechSynthesis.speak(utter)
        }
      }

      audioRef.current.onended = () => {
        try {
          if (currentAudioUrlRef.current) URL.revokeObjectURL(currentAudioUrlRef.current)
        } catch {}
        currentAudioUrlRef.current = null
        setSpeakingId(null)
      }

      await audioRef.current.play().catch((err) => {
        console.warn("[v0] Audio play() error - fallback to browser TTS:", err)
        try {
          if (currentAudioUrlRef.current) URL.revokeObjectURL(currentAudioUrlRef.current)
        } catch {}
        currentAudioUrlRef.current = null
        setSpeakingId(null)

        // Fallback to browser TTS on play error
        if ("speechSynthesis" in window) {
          const utter = new SpeechSynthesisUtterance(msg.content)
          utter.lang = lang
          utter.rate = 1
          utter.onend = () => setSpeakingId(null)
          setSpeakingId(msg.id)
          window.speechSynthesis.speak(utter)
        }
      })
      return
    } catch (err) {
      console.warn("TTS error, fallback to browser:", err)
    }

    /*  
    =============================================================
        Browser TTS fallback
    =============================================================
    */
    if ("speechSynthesis" in window) {
      const utter = new SpeechSynthesisUtterance(msg.content)
      utter.lang = lang
      utter.rate = 1
      utter.onend = () => setSpeakingId(null)
      setSpeakingId(msg.id)
      window.speechSynthesis.speak(utter)
      return
    }
  }

  /*  
  =============================================================
      RENDER CHAT WINDOW + VOICECHAT
  =============================================================
  */
  return (
    <section className="relative flex h-[calc(100dvh-4rem)] flex-1 flex-col overflow-hidden">
      <div ref={containerRef} className="scrollbar-thin flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === "user"
                ? "ml-auto w-fit max-w-[80%] animate-in fade-in slide-in-from-right-2 rounded-2xl bg-primary/20 px-4 py-2 ring-1 ring-primary/40"
                : "mr-auto w-fit max-w-[80%] animate-in fade-in slide-in-from-left-2 rounded-2xl bg-muted px-4 py-2"
            }
          >
            <div className="flex items-start gap-2">
              {m.role === "assistant" && m.content === "...Thinking" ? (
                <ThinkingBubble />
              ) : (
                <>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{m.content}</p>
                  <button
                    type="button"
                    onClick={() => toggleSpeak(m)}
                    className="shrink-0 rounded-md border bg-background/60 p-1 hover:bg-background"
                    aria-label={speakingId === m.id ? "Stop speaking" : "Speak this message"}
                  >
                    {speakingId === m.id ? (
                      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                        <path d="M6 6h12v12H6z" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                        <path d="M3 9v6h4l5 4V5L7 9H3zm14.5 3a3.5 3.5 0 0 0-2.5-3.346v6.692A3.5 3.5 0 0 0 17.5 12zm-2.5-7v2.06a5.5 5.5 0 0 1 0 9.88V19a7.5 7.5 0 0 0 0-15z" />
                      </svg>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <InteractionGuide flowType={flowType} />
      <ContextDisplay sessionId={sessionId} />

      <div className="border-t bg-background/70 p-3">
        <VoiceChat
          sessionId={sessionId}
          storageKeyPrefix={storageKeyPrefix}
          onNewMessages={(batch: Message[], flow) => {
            setMessages((prev) => {
              const next = [...prev]
              for (const m of batch) {
                const idx = next.findIndex((x) => x.id === m.id)
                if (idx !== -1) next[idx] = m
                else next.push(m)
              }
              return next
            })

            if (flow) setFlowType(flow) // clean, direct update
          }}
        />
      </div>
    </section>
  )
}
