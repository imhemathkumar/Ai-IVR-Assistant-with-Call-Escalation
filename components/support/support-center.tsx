"use client"

import type React from "react"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Phone, Clock, CheckCircle, AlertCircle, MessageSquare } from "lucide-react"
import type { SupportTicket } from "@/lib/escalation/escalation-service"
import { EscalationService } from "@/lib/escalation/escalation-service"

type TicketWithDuration = SupportTicket & {
  duration: string
  statusBadge: React.ReactNode
}

export function SupportCenter() {
  const [tickets, setTickets] = useState<TicketWithDuration[]>([])
  const [filter, setFilter] = useState<"all" | "open" | "resolved">("all")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const escalationService = new EscalationService()
    const allTickets = Array.from(escalationService["ticketsStore"]?.values?.() ?? [])

    const formattedTickets = allTickets
      .filter((ticket: { status: string }) => {
        if (filter === "all") return true
        if (filter === "open") return ticket.status !== "resolved"
        if (filter === "resolved") return ticket.status === "resolved"
        return true
      })
      .map((ticket: SupportTicket) => {
        const createdDate = new Date(ticket.createdAt)
        const resolvedDate = ticket.status === "resolved" ? new Date() : createdDate
        const durationMs = resolvedDate.getTime() - createdDate.getTime()
        const durationMins = Math.floor(durationMs / 60000)
        const duration = `${durationMins}m`

        let statusBadge: React.ReactNode
        switch (ticket.status) {
          case "resolved":
            statusBadge = (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-500/20 text-green-700 text-xs font-medium rounded-full">
                <CheckCircle className="h-3 w-3" />
                Resolved
              </span>
            )
            break
          case "escalated":
            statusBadge = (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-500/20 text-blue-700 text-xs font-medium rounded-full">
                <Phone className="h-3 w-3" />
                Escalated
              </span>
            )
            break
          case "open":
          default:
            statusBadge = (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-500/20 text-yellow-700 text-xs font-medium rounded-full">
                <AlertCircle className="h-3 w-3" />
                Open
              </span>
            )
        }

        return {
          ...ticket,
          duration,
          statusBadge,
        }
      })

    setTickets(formattedTickets)
    setLoading(false)
  }, [filter])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
          <Phone className="h-8 w-8 text-blue-600" />
          Support Center
        </h1>
        <p className="text-muted-foreground mt-1">Manage and track your support interactions</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total Tickets</p>
              <p className="text-3xl font-bold text-foreground">{tickets.length}</p>
            </div>
            <MessageSquare className="h-8 w-8 text-blue-600 opacity-50" />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Resolved</p>
              <p className="text-3xl font-bold text-green-600">
                {tickets.filter((t) => t.status === "resolved").length}
              </p>
            </div>
            <CheckCircle className="h-8 w-8 text-green-600 opacity-50" />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Open Issues</p>
              <p className="text-3xl font-bold text-yellow-600">
                {tickets.filter((t) => t.status !== "resolved").length}
              </p>
            </div>
            <AlertCircle className="h-8 w-8 text-yellow-600 opacity-50" />
          </div>
        </Card>
      </div>

      {/* Filter */}
      <div className="flex gap-2">
        <Button variant={filter === "all" ? "default" : "outline"} onClick={() => setFilter("all")} size="sm">
          All
        </Button>
        <Button variant={filter === "open" ? "default" : "outline"} onClick={() => setFilter("open")} size="sm">
          Open
        </Button>
        <Button variant={filter === "resolved" ? "default" : "outline"} onClick={() => setFilter("resolved")} size="sm">
          Resolved
        </Button>
      </div>

      {/* Tickets List */}
      <div className="space-y-3">
        {tickets.length === 0 ? (
          <Card className="p-8 text-center">
            <MessageSquare className="h-12 w-12 text-muted-foreground mx-auto mb-3 opacity-50" />
            <p className="text-muted-foreground">No support tickets yet</p>
          </Card>
        ) : (
          tickets.map((ticket) => (
            <Card key={ticket.id} className="p-4 hover:bg-accent transition-colors">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <h3 className="font-semibold text-foreground truncate">{ticket.id}</h3>
                    {ticket.statusBadge}
                  </div>

                  <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                    {ticket.agentNotes || "No agent notes yet"}
                  </p>

                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {ticket.duration}
                    </span>
                    <span className="bg-secondary px-2 py-1 rounded">{ticket.language.toUpperCase()}</span>
                    <span>{new Date(ticket.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    // Show ticket details modal
                    console.log("View ticket details:", ticket.id)
                  }}
                >
                  View
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
