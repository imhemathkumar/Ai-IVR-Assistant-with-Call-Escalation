// Server-side ticket creation endpoint for escalation system
import { type NextRequest, NextResponse } from "next/server"
import { getServerSupabase } from "@/lib/supabase/server-client"

export async function POST(request: NextRequest) {
  try {
    const supabase = getServerSupabase()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { ticketId, sessionId, issue, language, conversationSummary, isManualEscalation } = body

    if (!ticketId || !sessionId || !issue || !language) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    // Log ticket creation (in production, save to database)
    console.log("[v0] Ticket created via API:", {
      ticketId,
      userId: userData.user.id,
      sessionId,
      issue,
      language,
      isManualEscalation,
      timestamp: new Date().toISOString(),
    })

    return NextResponse.json({
      success: true,
      ticketId,
      message: "Support ticket created successfully",
    })
  } catch (error) {
    console.error("[v0] Ticket creation error:", error)
    return NextResponse.json({ error: "Failed to create support ticket" }, { status: 500 })
  }
}
