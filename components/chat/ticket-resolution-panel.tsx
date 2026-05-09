"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import type { SupportTicket } from "@/lib/escalation/escalation-service"
import { Download, CheckCircle, AlertCircle } from "lucide-react"

interface TicketResolutionPanelProps {
  ticket: SupportTicket
  onResolutionChange?: (updatedTicket: SupportTicket) => void
  isInCall?: boolean
}

export function TicketResolutionPanel({
  ticket,
  onResolutionChange,
  isInCall = false,
}: TicketResolutionPanelProps) {
  const [isExporting, setIsExporting] = useState(false)
  const [exportFormat, setExportFormat] = useState<"txt" | "json" | "pdf">("txt")
  const [userStatementText, setUserStatementText] = useState("")
  const [showManualInput, setShowManualInput] = useState(false)

  const handleManualResolution = async (statement: string) => {
    if (!statement.trim()) return

    try {
      const response = await fetch("/api/escalation/mark-resolution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketId: ticket.id,
          resolutionType: "manual",
          statement,
        }),
      })

      if (response.ok) {
        const updated = (await response.json()) as SupportTicket
        onResolutionChange?.(updated)
        setUserStatementText("")
        setShowManualInput(false)
        console.log("[v0] Ticket marked as manually resolved")
      }
    } catch (err) {
      console.error("[v0] Error marking manual resolution:", err)
    }
  }

  const handleAutomaticResolution = async (understanding: string, confidence: number) => {
    try {
      const response = await fetch("/api/escalation/mark-resolution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketId: ticket.id,
          resolutionType: "automatic",
          understanding,
          confidence,
        }),
      })

      if (response.ok) {
        const updated = (await response.json()) as SupportTicket
        onResolutionChange?.(updated)
        console.log("[v0] Ticket marked as automatically resolved")
      }
    } catch (err) {
      console.error("[v0] Error marking automatic resolution:", err)
    }
  }

  const handleExport = async (format: "txt" | "json" | "pdf") => {
    setIsExporting(true)
    try {
      const response = await fetch("/api/escalation/export-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketId: ticket.id,
          format,
        }),
      })

      if (!response.ok) {
        console.error("[v0] Export failed:", response.statusText)
        return
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `ticket-${ticket.id}.${format}`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (err) {
      console.error("[v0] Export error:", err)
    } finally {
      setIsExporting(false)
    }
  }

  const isResolved = ticket.status === "resolved"
  const resolutionType = ticket.resolutionType

  return (
    <div className="space-y-4">
      <Card className="p-4 border border-border">
        <div className="space-y-4">
          {/* Status Badge */}
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <h3 className="font-semibold text-foreground">Resolution Status</h3>
              <p className="text-sm text-muted-foreground">
                {isResolved
                  ? `Resolved (${resolutionType === "manual" ? "by user statement" : "by AI understanding"})`
                  : "Open - awaiting resolution"}
              </p>
            </div>
            <Badge variant={isResolved ? "default" : "secondary"} className="capitalize">
              {isResolved ? (
                <div className="flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" />
                  {ticket.status}
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {ticket.status}
                </div>
              )}
            </Badge>
          </div>

          {/* Manual Resolution Details */}
          {isResolved && resolutionType === "manual" && ticket.manualResolutionText && (
            <div className="bg-green-50 dark:bg-green-900/20 p-3 rounded-lg border border-green-200 dark:border-green-800">
              <p className="text-sm font-medium text-green-900 dark:text-green-100 mb-1">
                User Statement
              </p>
              <p className="text-sm text-green-800 dark:text-green-200 italic">
                "{ticket.manualResolutionText}"
              </p>
            </div>
          )}

          {/* Automatic Resolution Details */}
          {isResolved && resolutionType === "automatic" && ticket.resolution && (
            <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-sm font-medium text-blue-900 dark:text-blue-100 mb-1">
                AI Resolution
              </p>
              <p className="text-sm text-blue-800 dark:text-blue-200">{ticket.resolution}</p>
            </div>
          )}

          {/* In-Call Resolution Actions */}
          {isInCall && !isResolved && (
            <div className="space-y-3 border-t border-border pt-3">
              <p className="text-sm font-medium text-foreground">Mark as Resolved</p>

              {/* Manual Resolution */}
              <div className="space-y-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowManualInput(!showManualInput)}
                  className="w-full justify-start"
                >
                  User Said Issue is Resolved
                </Button>
                {showManualInput && (
                  <div className="space-y-2 pl-4 border-l-2 border-blue-200">
                    <input
                      type="text"
                      placeholder="What did the user say? (e.g., 'My issue is solved')"
                      value={userStatementText}
                      onChange={(e) => setUserStatementText(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-border rounded-md"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleManualResolution(userStatementText)}
                        disabled={!userStatementText.trim()}
                        className="flex-1"
                      >
                        Confirm Manual Resolution
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setShowManualInput(false)
                          setUserStatementText("")
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Automatic Resolution (AI Understanding) */}
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  handleAutomaticResolution(
                    "Issue appears resolved based on conversation context",
                    0.85,
                  )
                }
                className="w-full justify-start"
              >
                AI Determines Issue Resolved
              </Button>
            </div>
          )}

          {/* Export Section */}
          <div className="border-t border-border pt-3 space-y-2">
            <p className="text-sm font-medium text-foreground">Export Conversation</p>
            <div className="flex gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExport("txt")}
                disabled={isExporting}
                className="gap-2"
              >
                <Download className="w-4 h-4" />
                TXT
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExport("json")}
                disabled={isExporting}
                className="gap-2"
              >
                <Download className="w-4 h-4" />
                JSON
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExport("pdf")}
                disabled={isExporting}
                className="gap-2"
              >
                <Download className="w-4 h-4" />
                PDF
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}
