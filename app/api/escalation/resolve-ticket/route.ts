// Server-side endpoint to fetch user's support tickets
import { type NextRequest, NextResponse } from "next/server"
import { getServerSupabase } from "@/lib/supabase/server-client"

export async function GET(request: NextRequest) {
  try {
    const supabase = await getServerSupabase()
    const { data: userData } = await supabase.auth.getUser()

    if (!userData.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // For now, returning empty array as tickets are stored client-side
    const tickets: any[] = []

    return NextResponse.json({
      success: true,
      tickets,
      userId: userData.user.id,
    })
  } catch (error) {
    console.error("[v0] Ticket fetch error:", error)
    return NextResponse.json({ error: "Failed to fetch support tickets" }, { status: 500 })
  }
}
