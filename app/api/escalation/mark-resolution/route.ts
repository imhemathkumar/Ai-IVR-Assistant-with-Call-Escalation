import "server-only"
import { NextRequest, NextResponse } from "next/server"
import { getEscalationService } from "@/lib/escalation/escalation-service"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  try {
    console.log("[v0] Mark ticket resolved endpoint called")
    
    const body = await req.json()
    const { ticketId } = body as { ticketId: string }

    console.log("[v0] Mark resolved request - ticketId:", ticketId)

    if (!ticketId) {
      return NextResponse.json({ error: "Ticket ID required" }, { status: 400 })
    }

    const service = getEscalationService()
    const ticket = service.resolveTicketManual(
      ticketId,
      "User marked as resolved from support dashboard",
      "Manually resolved by user"
    )

    if (!ticket) {
      console.warn("[v0] Ticket not found:", ticketId)
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 })
    }

    console.log("[v0] Ticket marked as resolved:", ticketId)

    return NextResponse.json({
      success: true,
      ticket,
    })
  } catch (error) {
    console.error("[v0] Error marking ticket resolved:", error)
    return NextResponse.json({ error: "Failed to mark ticket as resolved" }, { status: 500 })
  }
}
