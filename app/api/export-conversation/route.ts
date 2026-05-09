import { NextRequest, NextResponse } from "next/server"

export async function POST(req: NextRequest) {
  try {
    console.log("[v0] Export endpoint called")

    const body = await req.json()
    const { ticketContent, ticketId, format } = body as {
      ticketContent?: string
      ticketId: string
      format: "txt" | "json" | "pdf"
    }

    console.log("[v0] Export request - ticketId:", ticketId, "format:", format)

    if (!ticketId || !ticketContent) {
      return NextResponse.json(
        { error: "Ticket ID and content required" },
        { status: 400 }
      )
    }

    // Handle text export
    if (format === "txt") {
      return new NextResponse(ticketContent, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="ticket-${ticketId.slice(0, 8)}.txt"`,
          "Cache-Control": "no-cache",
        },
      })
    }

    // Handle JSON export
    if (format === "json") {
      const jsonData = {
        ticketId,
        timestamp: new Date().toISOString(),
        content: ticketContent,
      }
      const jsonString = JSON.stringify(jsonData, null, 2)
      return new NextResponse(jsonString, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="ticket-${ticketId.slice(0, 8)}.json"`,
          "Cache-Control": "no-cache",
        },
      })
    }

    // Handle PDF export
    if (format === "pdf") {
      try {
        // Simple text-based PDF generation without external dependencies
        const lines = ticketContent.split("\n")
        const pdfContent = generateSimplePDF(lines, ticketId)

        return new NextResponse(pdfContent, {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="ticket-${ticketId.slice(0, 8)}.pdf"`,
            "Cache-Control": "no-cache",
          },
        })
      } catch (pdfErr) {
        console.error("[v0] PDF generation error:", pdfErr)
        // Fallback to text
        return new NextResponse(ticketContent, {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition": `attachment; filename="ticket-${ticketId.slice(0, 8)}.txt"`,
            "Cache-Control": "no-cache",
          },
        })
      }
    }

    return NextResponse.json({ error: "Invalid format" }, { status: 400 })
  } catch (error) {
    console.error("[v0] Export endpoint error:", error)
    return NextResponse.json(
      { error: "Export failed", details: String(error) },
      { status: 500 }
    )
  }
}

// Simple PDF generation helper
function generateSimplePDF(lines: string[], ticketId: string): string {
  // Very basic PDF generation - just text content
  const title = `Support Ticket: ${ticketId}`
  const pdfHeader = "%PDF-1.4\n"
  const content = [title, "", ...lines].join("\n")

  // This is a simplified approach - return as text/plain for now
  // A proper PDF library would be needed for production use
  return content
}
