"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { X, Download } from "lucide-react"
import { useState } from "react"
import type { SupportTicket } from "@/lib/escalation/escalation-service"

type TicketDetailsModalProps = {
  ticket: SupportTicket | null
  isOpen: boolean
  onClose: () => void
}

export function TicketDetailsModal({ ticket, isOpen, onClose }: TicketDetailsModalProps) {
  const [exporting, setExporting] = useState<string | null>(null)

  if (!isOpen || !ticket) return null

  const createdDate = new Date(ticket.createdAt)

  const handleExport = async (format: "txt" | "pdf" | "json") => {
    setExporting(format)
    try {
      console.log("[v0] Exporting ticket:", ticket.id, "format:", format)
      
      const response = await fetch("/api/export-conversation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId: ticket.id, format }),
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
      link.download = `ticket-${ticket.id.slice(0, 8)}.${format}`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      
      console.log("[v0] Export successful")
    } catch (error) {
      console.error("[v0] Export error:", error)
    } finally {
      setExporting(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-background">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border p-6 sticky top-0 bg-background z-10">
          <h2 className="text-2xl font-bold text-foreground">Ticket Details</h2>
          <button onClick={onClose} className="p-1 hover:bg-secondary rounded-md transition-colors" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Ticket Info */}
          <div className="space-y-4">
            <div>
              <p className="text-xs text-muted-foreground font-medium mb-2">Ticket ID</p>
              <p className="font-mono text-sm text-foreground break-all bg-secondary p-2 rounded">{ticket.id}</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground font-medium mb-2">Status</p>
                <Badge className={ticket.status === "resolved" ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200" : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200"}>
                  {ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1)}
                </Badge>
              </div>
              {ticket.resolutionType && (
                <div>
                  <p className="text-xs text-muted-foreground font-medium mb-2">Resolution Type</p>
                  <Badge className={ticket.resolutionType === "manual" ? "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200" : "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200"}>
                    {ticket.resolutionType === "manual" ? "Manual" : "Automatic"}
                  </Badge>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground font-medium mb-1">Created</p>
                <p className="text-sm text-foreground">{createdDate.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground font-medium mb-1">Language</p>
                <p className="text-sm text-foreground uppercase">{ticket.language}</p>
              </div>
            </div>
          </div>

          {/* Initial Issue */}
          <div>
            <p className="text-xs text-muted-foreground font-medium mb-2">Initial Issue</p>
            <div className="bg-secondary p-4 rounded-lg">
              <p className="text-sm text-foreground">{ticket.issue}</p>
            </div>
          </div>

          {/* Agent Notes */}
          <div>
            <p className="text-xs text-muted-foreground font-medium mb-2">Agent Notes</p>
            <div className="bg-secondary p-4 rounded-lg">
              <p className="text-sm text-foreground">{ticket.agentNotes || "No notes"}</p>
            </div>
          </div>

          {/* Resolution */}
          {ticket.status === "resolved" && (
            <>
              {ticket.resolution && (
                <div>
                  <p className="text-xs text-muted-foreground font-medium mb-2">Resolution Details</p>
                  <div className="bg-green-50 dark:bg-green-950/20 p-4 rounded-lg border border-green-200 dark:border-green-900">
                    <p className="text-sm text-green-900 dark:text-green-200">{ticket.resolution}</p>
                  </div>
                </div>
              )}
              {ticket.manualResolutionText && (
                <div>
                  <p className="text-xs text-muted-foreground font-medium mb-2">User's Resolution Statement</p>
                  <div className="bg-purple-50 dark:bg-purple-950/20 p-4 rounded-lg border border-purple-200 dark:border-purple-900">
                    <p className="text-sm text-purple-900 dark:text-purple-200">"{ticket.manualResolutionText}"</p>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Conversation */}
          {ticket.conversationSummary && (
            <div>
              <p className="text-xs text-muted-foreground font-medium mb-2">Conversation Summary</p>
              <div className="bg-secondary p-4 rounded-lg max-h-48 overflow-y-auto">
                <p className="text-sm text-foreground whitespace-pre-wrap">{ticket.conversationSummary}</p>
              </div>
            </div>
          )}

          {/* Actions */}
          {ticket.status === "resolved" && (
            <div className="pt-4 border-t border-border">
              <p className="text-xs font-medium text-muted-foreground mb-3">Download Conversation</p>
              <div className="flex gap-2 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exporting !== null}
                  onClick={() => handleExport("txt")}
                  className="gap-2 bg-transparent"
                >
                  <Download className="h-4 w-4" />
                  {exporting === "txt" ? "Downloading..." : "TXT"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exporting !== null}
                  onClick={() => handleExport("pdf")}
                  className="gap-2 bg-transparent"
                >
                  <Download className="h-4 w-4" />
                  {exporting === "pdf" ? "Downloading..." : "PDF"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exporting !== null}
                  onClick={() => handleExport("json")}
                  className="gap-2 bg-transparent"
                >
                  <Download className="h-4 w-4" />
                  {exporting === "json" ? "Downloading..." : "JSON"}
                </Button>
              </div>
            </div>
          )}
          <div className="flex gap-2 pt-4 border-t border-border mt-4">
            <Button onClick={onClose} className="ml-auto">
              Close
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
