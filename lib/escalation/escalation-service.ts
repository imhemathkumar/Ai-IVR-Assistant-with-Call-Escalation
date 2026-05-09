// lib/escalation/escalation-service.ts
import type { Message } from "@/types/chat"
import { generateUUID } from "@/lib/utils"

export type SupportTicket = {
  id: string
  sessionId: string
  userId?: string
  createdAt: number
  updatedAt: number
  issue: string
  language: string
  status: "open" | "resolved" | "escalated"
  conversationSummary: string
  resolution?: string
  resolutionType?: "manual" | "automatic" // Hybrid resolution tracking
  agentNotes?: string
  fullConversation?: Array<{ role: string; content: string; timestamp: number }> // Store full conversation
  manualResolutionText?: string // What user said to mark as resolved
}

export type EscalationContext = {
  sessionId: string
  userId?: string
  userMessage: string
  language: string
  conversationHistory: Message[]
  failureReason?: string
  isManualEscalation: boolean
}

export class EscalationService {
  private ticketsStore: Map<string, SupportTicket> = new Map()
  private storageKey = "escalation:tickets:v2"

  constructor() {
    this.loadTickets()
  }

  private loadTickets() {
    if (typeof window === "undefined") return
    try {
      const raw = localStorage.getItem(this.storageKey)
      if (!raw) return
      const tickets = JSON.parse(raw) as SupportTicket[]
      tickets.forEach((t) => this.ticketsStore.set(t.id, t))
    } catch (err) {
      console.error("[v0] Failed to load tickets:", err)
    }
  }

  private saveTickets() {
    if (typeof window === "undefined") return
    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify(Array.from(this.ticketsStore.values())),
      )
    } catch (err) {
      console.error("[v0] Failed to save tickets:", err)
    }
  }

  createTicket(context: EscalationContext): SupportTicket {
    try {
      const fullConversation = Array.isArray(context.conversationHistory)
        ? context.conversationHistory.map((msg, idx) => ({
            role: msg.role || "user",
            content: msg.content || "",
            timestamp: Date.now() - (context.conversationHistory.length - idx) * 1000,
          }))
        : []

      const ticket: SupportTicket = {
        id: generateUUID(),
        sessionId: context.sessionId,
        userId: context.userId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        issue: context.userMessage || "Issue not specified",
        language: context.language || "en",
        status: "escalated",
        conversationSummary: this.generateSummary(context.conversationHistory),
        fullConversation,
        agentNotes: context.failureReason
          ? `Initial failure: ${context.failureReason}`
          : undefined,
      }

      this.ticketsStore.set(ticket.id, ticket)
      this.saveTickets()
      return ticket
    } catch (err) {
      console.error("[v0] Error creating ticket:", err)
      const fallbackTicket: SupportTicket = {
        id: generateUUID(),
        sessionId: context.sessionId,
        userId: context.userId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        issue: "Error creating ticket",
        language: context.language || "en",
        status: "open",
        conversationSummary: "Ticket creation failed",
      }
      this.ticketsStore.set(fallbackTicket.id, fallbackTicket)
      this.saveTickets()
      return fallbackTicket
    }
  }

  // Resolve ticket with hybrid tracking (manual or automatic)
  resolveTicket(
    ticketId: string,
    resolution: string,
    resolutionType: "manual" | "automatic" = "automatic",
    agentNotes?: string,
    manualResolutionText?: string,
  ): SupportTicket | null {
    const ticket = this.ticketsStore.get(ticketId)
    if (!ticket) return null

    ticket.status = "resolved"
    ticket.updatedAt = Date.now()
    ticket.resolution = resolution
    ticket.resolutionType = resolutionType
    if (agentNotes) ticket.agentNotes = agentNotes
    if (manualResolutionText) ticket.manualResolutionText = manualResolutionText

    this.saveTickets()
    return ticket
  }

  // Mark ticket as resolved based on user's voice statement (manual)
  resolveTicketManual(
    ticketId: string,
    userStatement: string,
    agentNotes?: string,
  ): SupportTicket | null {
    const ticket = this.ticketsStore.get(ticketId)
    if (!ticket) return null

    ticket.status = "resolved"
    ticket.updatedAt = Date.now()
    ticket.resolutionType = "manual"
    ticket.manualResolutionText = userStatement
    ticket.resolution = `User stated: "${userStatement}"`
    if (agentNotes) ticket.agentNotes = agentNotes

    this.saveTickets()
    return ticket
  }

  // Mark ticket as resolved based on AI understanding (automatic)
  resolveTicketAutomatic(
    ticketId: string,
    aiUnderstanding: string,
    confidence: number,
  ): SupportTicket | null {
    const ticket = this.ticketsStore.get(ticketId)
    if (!ticket) return null

    ticket.status = "resolved"
    ticket.updatedAt = Date.now()
    ticket.resolutionType = "automatic"
    ticket.resolution = `AI determined resolution (confidence: ${(confidence * 100).toFixed(1)}%): ${aiUnderstanding}`
    ticket.agentNotes = `Automatically resolved with ${(confidence * 100).toFixed(1)}% confidence`

    this.saveTickets()
    return ticket
  }

  reopenTicket(ticketId: string): SupportTicket | null {
    const ticket = this.ticketsStore.get(ticketId)
    if (!ticket) return null

    ticket.status = "open"
    ticket.updatedAt = Date.now()

    this.saveTickets()
    return ticket
  }

  getTicket(ticketId: string): SupportTicket | null {
    return this.ticketsStore.get(ticketId) ?? null
  }

  getAllTickets(): SupportTicket[] {
    return Array.from(this.ticketsStore.values()).sort(
      (a, b) => b.createdAt - a.createdAt,
    )
  }

  getSessionTickets(sessionId: string): SupportTicket[] {
    return Array.from(this.ticketsStore.values())
      .filter((t) => t.sessionId === sessionId)
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  // Export ticket conversation as plain text
  exportAsText(ticketId: string): string | null {
    const ticket = this.ticketsStore.get(ticketId)
    if (!ticket) return null

    let text = `=== SUPPORT TICKET TRANSCRIPT ===\n\n`
    text += `Ticket ID: ${ticket.id}\n`
    text += `Status: ${ticket.status}\n`
    text += `Resolution Type: ${ticket.resolutionType || "N/A"}\n`
    text += `Language: ${ticket.language}\n`
    text += `Created: ${new Date(ticket.createdAt).toISOString()}\n`
    text += `Updated: ${new Date(ticket.updatedAt).toISOString()}\n\n`

    text += `=== ISSUE ===\n${ticket.issue}\n\n`

    if (ticket.fullConversation && ticket.fullConversation.length > 0) {
      text += `=== CONVERSATION ===\n`
      ticket.fullConversation.forEach((msg) => {
        const role = msg.role === "user" ? "Customer" : "Agent"
        const time = new Date(msg.timestamp).toLocaleTimeString()
        text += `[${time}] ${role}: ${msg.content}\n\n`
      })
    }

    if (ticket.resolution) {
      text += `=== RESOLUTION ===\n${ticket.resolution}\n\n`
    }

    if (ticket.manualResolutionText) {
      text += `=== MANUAL RESOLUTION STATEMENT ===\n${ticket.manualResolutionText}\n\n`
    }

    if (ticket.agentNotes) {
      text += `=== NOTES ===\n${ticket.agentNotes}\n`
    }

    return text
  }

  // Export ticket conversation as JSON
  exportAsJSON(ticketId: string): object | null {
    const ticket = this.ticketsStore.get(ticketId)
    if (!ticket) return null
    return {
      ticket: {
        id: ticket.id,
        status: ticket.status,
        resolutionType: ticket.resolutionType,
        language: ticket.language,
        createdAt: new Date(ticket.createdAt).toISOString(),
        updatedAt: new Date(ticket.updatedAt).toISOString(),
      },
      issue: ticket.issue,
      conversation: ticket.fullConversation || [],
      resolution: {
        status: ticket.resolution,
        manual: ticket.manualResolutionText,
      },
      notes: ticket.agentNotes,
    }
  }

  private generateSummary(messages: Message[] | undefined): string {
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return "No conversation history available"
    }
    try {
      const userMsgs = messages
        .filter((m) => m && m.role === "user")
        .map((m) => (m.content || "").trim())
        .filter((text) => text.length > 0)
      return userMsgs.slice(-10).join(" | ") || "No user messages found"
    } catch (err) {
      console.error("[v0] Error generating summary:", err)
      return "Unable to generate summary"
    }
  }
}

let escalationService: EscalationService | null = null

export function getEscalationService(): EscalationService {
  if (!escalationService) escalationService = new EscalationService()
  return escalationService
}
