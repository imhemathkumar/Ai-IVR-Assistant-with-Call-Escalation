"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { type AgentConversation } from "@/lib/escalation/gemini-agent"

// Call the escalation agent endpoint with dataset-first routing
async function generateAgentResponse(
  conversation: AgentConversation[],
  language: string,
  sessionId?: string,
  userName?: string,
) {
  try {
    const response = await fetch("/api/escalation/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversation,
        language,
        sessionId,
        userName,
      }),
    })

    if (!response.ok) {
      console.error("[v0] Agent API error:", response.status)
      return { text: "I'm here to help. How can I assist you?" }
    }

    const data = await response.json()
    console.log("[v0] Agent response:", data.responseSource, "autoSpeak:", data.autoSpeak)
    return data
  } catch (error) {
    console.error("[v0] Agent API call failed:", error)
    return { text: "I'm here to help. How can I assist you?" }
  }
}
import { EscalationService, type SupportTicket } from "@/lib/escalation/escalation-service"
import { getEscalationMessage, getLanguageCode } from "@/lib/escalation/language-support"

type LiveAgentModalProps = {
  isOpen: boolean
  onClose: () => void
  sessionId: string
  userLanguage: string
  initialIssue: string
  conversationHistory: any[]
  onResolved?: (ticket: SupportTicket) => void
  onUnresolved?: (ticket: SupportTicket) => void
}

export function LiveAgentModal({
  isOpen,
  onClose,
  sessionId,
  userLanguage,
  initialIssue,
  conversationHistory,
  onResolved,
  onUnresolved,
}: LiveAgentModalProps) {
  const langCode = getLanguageCode(userLanguage)

  const [agentConversation, setAgentConversation] = useState<AgentConversation[]>([
    {
      role: "assistant",
      content: getEscalationMessage(userLanguage, "agentConnected"),
      language: userLanguage,
    },
  ])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [ticket, setTicket] = useState<SupportTicket | null>(null)
  const [isResolved, setIsResolved] = useState(false)
  const conversationEndRef = useRef<HTMLDivElement>(null)
  const escalationService = useRef(new EscalationService())

  // Create ticket on mount
  useEffect(() => {
    if (isOpen && !ticket) {
      const newTicket = escalationService.current.createTicket({
        sessionId,
        userMessage: initialIssue,
        language: userLanguage,
        conversationHistory,
        isManualEscalation: true,
      })
      setTicket(newTicket)
    }
  }, [isOpen, sessionId, initialIssue, userLanguage, conversationHistory, ticket])

  // Auto scroll to bottom
  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [agentConversation])

  async function handleSendMessage() {
    if (!input.trim()) return

    const userMessage = input.trim()
    setInput("")
    setLoading(true)

    const newUserMsg: AgentConversation = {
      role: "user",
      content: userMessage,
      language: userLanguage,
    }

    setAgentConversation((prev) => [...prev, newUserMsg])

    try {
      const response = await generateAgentResponse([...agentConversation, newUserMsg], userLanguage, sessionId)

      const assistantMsg: AgentConversation = {
        role: "assistant",
        content: response.text,
        language: userLanguage,
      }

      setAgentConversation((prev) => [...prev, assistantMsg])

      // Log response source and auto-speak
      console.log("[v0] Agent response source:", response.responseSource, "autoSpeak:", response.autoSpeak)

      // Check if resolution confirmed
      if (userMessage.toLowerCase().includes("yes") || userMessage.toLowerCase().includes("resolved")) {
        setIsResolved(true)

        if (ticket) {
          const resolvedTicket = escalationService.current.resolveTicket(
            ticket.id,
            response.text,
            "manual",
          )
          if (resolvedTicket) {
            setTicket(resolvedTicket)
            onResolved?.(resolvedTicket)
          }
        }
      }
    } catch (error) {
      console.error("[v0] Agent error:", error)
      const errorMsg: AgentConversation = {
        role: "assistant",
        content: "I apologize for the inconvenience. Let me get a human agent to assist you.",
        language: userLanguage,
      }
      setAgentConversation((prev) => [...prev, errorMsg])
    } finally {
      setLoading(false)
    }
  }

  function handleEndSession() {
    if (ticket && !isResolved) {
      const updatedTicket = escalationService.current.reopenTicket(ticket.id)
      if (updatedTicket) {
        onUnresolved?.(updatedTicket)
      }
    }
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <Card className="h-[600px] w-full max-w-2xl flex flex-col bg-background border-2 border-primary">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-xl font-bold text-foreground">Live AI Agent Support</h2>
          <span className="text-xs font-medium text-green-600 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-green-600 animate-pulse" />
            Connected
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {agentConversation.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-xs rounded-lg px-4 py-2 ${
                  msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                <p className="text-sm">{msg.content}</p>
              </div>
            </div>
          ))}
          <div ref={conversationEndRef} />
        </div>

        {isResolved && (
          <div className="border-t border-border bg-green-50 px-6 py-4">
            <p className="text-sm font-medium text-green-900">
              Issue resolved! A support ticket has been created for your records.
            </p>
          </div>
        )}

        <div className="border-t border-border p-4">
          <div className="flex gap-2">
            <Input
              placeholder="Type your message..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !loading) {
                  handleSendMessage()
                }
              }}
              disabled={loading || isResolved}
              className="flex-1"
            />
            <Button onClick={handleSendMessage} disabled={loading || isResolved || !input.trim()} className="px-6">
              {loading ? "Sending..." : "Send"}
            </Button>
            <Button onClick={handleEndSession} variant="outline" className="px-6 bg-transparent">
              Close
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
