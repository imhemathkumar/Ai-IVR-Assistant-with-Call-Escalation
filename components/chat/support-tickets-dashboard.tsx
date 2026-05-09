"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { getEscalationService, type SupportTicket } from "@/lib/escalation/escalation-service"

export function SupportTicketsDashboard() {
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [filter, setFilter] = useState<"all" | "open" | "resolved" | "escalated">("all")
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState<string | null>(null)
  const [marking, setMarking] = useState<string | null>(null)

  const refreshTickets = () => {
    const service = getEscalationService()
    const allTickets = service.getAllTickets()
    setTickets(allTickets)
  }

  useEffect(() => {
    refreshTickets()
    setLoading(false)
  }, [])

  const handleExport = async (ticketId: string, format: "txt" | "pdf" | "json") => {
    setExporting(ticketId)
    try {
      console.log("[v0] Starting export for ticket:", ticketId, "format:", format)

      // Get ticket from service
      const service = getEscalationService()
      const ticket = service.getTicket(ticketId)

      if (!ticket) {
        console.error("[v0] Ticket not found locally:", ticketId)
        return
      }

      // Generate text content locally
      let ticketContent = service.exportAsText(ticketId)
      if (!ticketContent) {
        ticketContent = `Ticket ID: ${ticket.id}\nIssue: ${ticket.issue}\nStatus: ${ticket.status}\nCreated: ${new Date(ticket.createdAt).toISOString()}`
      }

      const response = await fetch("/api/export-conversation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId, ticketContent, format }),
      })

      console.log("[v0] Export response status:", response.status)

      if (!response.ok) {
        const errorText = await response.text()
        console.error("[v0] Export failed:", response.status, errorText)
        return
      }

      const data = await response.blob()
      const url = URL.createObjectURL(data)
      const link = document.createElement("a")
      link.href = url
      link.download = `ticket-${ticketId.slice(0, 8)}.${format}`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      console.log("[v0] Export successful for format:", format)
    } catch (error) {
      console.error("[v0] Export error:", error)
    } finally {
      setExporting(null)
    }
  }

  const handleMarkResolved = async (ticketId: string) => {
    setMarking(ticketId)
    try {
      console.log("[v0] Marking ticket as resolved:", ticketId)

      // Mark as resolved locally first
      const service = getEscalationService()
      const ticket = service.resolveTicketManual(
        ticketId,
        "User marked as resolved from support dashboard",
        "Manually resolved by user"
      )

      if (!ticket) {
        console.error("[v0] Failed to mark ticket as resolved")
        return
      }

      console.log("[v0] Ticket marked as resolved successfully")
      refreshTickets()

      // Also try the API call for server-side logging (non-blocking)
      fetch("/api/mark-ticket-resolved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId }),
      }).catch((error) => {
        console.warn("[v0] Server-side mark resolved failed:", error)
      })
    } catch (error) {
      console.error("[v0] Mark resolved error:", error)
    } finally {
      setMarking(null)
    }
  }

  const filteredTickets = tickets.filter((ticket) => {
    if (filter === "all") return true
    return ticket.status === filter
  })

  const getStatusColor = (status: string) => {
    switch (status) {
      case "resolved":
        return "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200"
      case "escalated":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200"
      case "open":
        return "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200"
      default:
        return "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
    }
  }

  const getResolutionTypeColor = (resolutionType?: string) => {
    switch (resolutionType) {
      case "manual":
        return "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200"
      case "automatic":
        return "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200"
      default:
        return "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
    }
  }

  const getLanguageName = (lang: string) => {
    const names: Record<string, string> = {
      "en-US": "English",
      "hi-IN": "Hindi",
      "te-IN": "Telugu",
      "ta-IN": "Tamil",
    }
    return names[lang] || lang
  }

  if (loading) {
    return <div className="text-center py-8">Loading tickets...</div>
  }

  return (
    <div className="w-full max-w-6xl mx-auto p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground mb-4">Support Tickets</h2>
        <div className="flex gap-2">
          {(["all", "open", "escalated", "resolved"] as const).map((status) => (
            <Button
              key={status}
              variant={filter === status ? "default" : "outline"}
              onClick={() => setFilter(status)}
              className="capitalize"
            >
              {status} ({filteredTickets.length})
            </Button>
          ))}
        </div>
      </div>

      {filteredTickets.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">No support tickets found.</Card>
      ) : (
        <div className="space-y-4">
          {filteredTickets.map((ticket) => (
            <Card key={ticket.id} className="p-6 border border-border hover:border-foreground/30 transition-colors">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-3 flex-wrap">
                    <h3 className="text-lg font-semibold text-foreground">
                      Ticket #{ticket.id.slice(0, 8).toUpperCase()}
                    </h3>
                    <Badge className={getStatusColor(ticket.status)}>
                      {ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1)}
                    </Badge>
                    {ticket.resolutionType && (
                      <Badge className={getResolutionTypeColor(ticket.resolutionType)}>
                        {ticket.resolutionType === "manual" ? "Manual Resolved" : "Auto Resolved"}
                      </Badge>
                    )}
                    <span className="text-xs text-muted-foreground bg-secondary px-2 py-1 rounded">
                      {getLanguageName(ticket.language)}
                    </span>
                  </div>
                  <p className="text-sm text-foreground font-medium mb-2">
                    Issue: {ticket.issue.substring(0, 100)}
                    {ticket.issue.length > 100 ? "..." : ""}
                  </p>
                </div>
              </div>

              <div className="mb-4 p-3 bg-muted rounded text-sm">
                <p className="text-muted-foreground">
                  <span className="font-medium">Summary:</span> {ticket.conversationSummary}
                </p>
              </div>

              {ticket.resolution && (
                <div className="mb-4 p-3 bg-green-50 dark:bg-green-950/20 rounded text-sm border border-green-200 dark:border-green-900">
                  <p className="text-green-900 dark:text-green-200">
                    <span className="font-medium">Resolution:</span> {ticket.resolution}
                  </p>
                </div>
              )}

              {ticket.manualResolutionText && (
                <div className="mb-4 p-3 bg-purple-50 dark:bg-purple-950/20 rounded text-sm border border-purple-200 dark:border-purple-900">
                  <p className="text-purple-900 dark:text-purple-200">
                    <span className="font-medium">User Statement:</span> "{ticket.manualResolutionText}"
                  </p>
                </div>
              )}

              {ticket.agentNotes && (
                <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-950/20 rounded text-sm border border-blue-200 dark:border-blue-900">
                  <p className="text-blue-900 dark:text-blue-200">
                    <span className="font-medium">Agent Notes:</span> {ticket.agentNotes}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 mb-4 flex-wrap text-xs text-muted-foreground">
                <span>
                  Created: {new Date(ticket.createdAt).toLocaleDateString()} at{" "}
                  {new Date(ticket.createdAt).toLocaleTimeString()}
                </span>
                <span>
                  Updated: {new Date(ticket.updatedAt).toLocaleDateString()} at{" "}
                  {new Date(ticket.updatedAt).toLocaleTimeString()}
                </span>
              </div>

              {ticket.status === "open" && (
                <div className="pt-4 border-t border-border">
                  <Button
                    size="sm"
                    onClick={() => handleMarkResolved(ticket.id)}
                    disabled={marking === ticket.id}
                    className="w-full bg-green-600 hover:bg-green-700 text-white"
                  >
                    {marking === ticket.id ? "Marking as Resolved..." : "Mark as Resolved"}
                  </Button>
                </div>
              )}

              {ticket.status === "resolved" && (
                <div className="pt-4 border-t border-border">
                  <p className="text-xs font-medium text-muted-foreground mb-3">Download Conversation</p>
                  <div className="flex gap-2 flex-wrap">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={exporting === ticket.id}
                      onClick={() => handleExport(ticket.id, "txt")}
                      className="text-xs"
                    >
                      {exporting === ticket.id ? "Downloading..." : "TXT"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={exporting === ticket.id}
                      onClick={() => handleExport(ticket.id, "pdf")}
                      className="text-xs"
                    >
                      {exporting === ticket.id ? "Downloading..." : "PDF"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={exporting === ticket.id}
                      onClick={() => handleExport(ticket.id, "json")}
                      className="text-xs"
                    >
                      {exporting === ticket.id ? "Downloading..." : "JSON"}
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
