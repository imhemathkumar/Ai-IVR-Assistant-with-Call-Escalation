import "server-only"
import { NextRequest, NextResponse } from "next/server"
import { getEscalationService } from "@/lib/escalation/escalation-service"

export async function POST(req: NextRequest) {
  try {
    const { ticketId, format } = (await req.json()) as {
      ticketId: string
      format: "txt" | "json" | "pdf"
    }

    if (!ticketId) {
      return NextResponse.json({ error: "Ticket ID required" }, { status: 400 })
    }

    const service = getEscalationService()
    const ticket = service.getTicket(ticketId)

    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 })
    }

    if (format === "txt") {
      const textContent = service.exportAsText(ticketId)
      if (!textContent) {
        return NextResponse.json({ error: "Failed to export" }, { status: 500 })
      }

      return new NextResponse(textContent, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="ticket-${ticketId}.txt"`,
        },
      })
    }

    if (format === "json") {
      const jsonContent = service.exportAsJSON(ticketId)
      if (!jsonContent) {
        return NextResponse.json({ error: "Failed to export" }, { status: 500 })
      }

      return NextResponse.json(jsonContent, {
        status: 200,
        headers: {
          "Content-Disposition": `attachment; filename="ticket-${ticketId}.json"`,
        },
      })
    }

    if (format === "pdf") {
      const textContent = service.exportAsText(ticketId)
      if (!textContent) {
        return NextResponse.json({ error: "Failed to export" }, { status: 500 })
      }

      // For PDF generation, we'll use a simple approach with pdfkit
      try {
        const PDFDocument = require("pdfkit")
        const doc = new PDFDocument()
        const chunks: Buffer[] = []

        doc.on("data", (chunk: Buffer) => chunks.push(chunk))
        doc.on("end", () => {})

        doc.fontSize(14).text("Support Ticket Transcript", { underline: true })
        doc.moveDown()
        doc.fontSize(10).text(textContent)
        doc.end()

        const pdfBuffer = Buffer.concat(chunks)

        return new NextResponse(pdfBuffer, {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="ticket-${ticketId}.pdf"`,
          },
        })
      } catch (err) {
        console.error("[v0] PDF generation error:", err)
        // Fallback to text if PDF fails
        const textContent = service.exportAsText(ticketId)
        return new NextResponse(textContent, {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition": `attachment; filename="ticket-${ticketId}.txt"`,
          },
        })
      }
    }

    return NextResponse.json({ error: "Invalid format" }, { status: 400 })
  } catch (error) {
    console.error("[v0] Export ticket error:", error)
    return NextResponse.json({ error: "Export failed" }, { status: 500 })
  }
}
