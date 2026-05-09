"use client"

import { useEffect, useState } from "react"

interface ContextInfo {
  flowType?: string
  state?: string
  orderNumber?: string
  customerName?: string
  email?: string
  phone?: string
  issueDescription?: string
}

export default function ContextDisplay({ sessionId }: { sessionId: string }) {
  const [context, setContext] = useState<ContextInfo | null>(null)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    const FLASK_URL = process.env.NEXT_PUBLIC_FLASK_URL || "http://localhost:8000"

    async function fetchContext() {
      try {
        const res = await fetch(`${FLASK_URL}/context?sessionId=${sessionId}`)
        const data = await res.json()
        if (data.context) {
          setContext(data.context)
        }
      } catch (err) {
        console.error("[v0] Failed to fetch context:", err)
      }
    }

    // Poll for context updates
    const interval = setInterval(fetchContext, 2000)
    return () => clearInterval(interval)
  }, [sessionId])

  if (!context?.flowType) return null

  const flowTypeLabel = context.flowType
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")

  return (
    <div className="border-t bg-background/50 p-3">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-full text-sm font-medium text-muted-foreground hover:text-foreground transition"
      >
        <span>Conversation Context: {flowTypeLabel}</span>
        <svg
          className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {isOpen && context && (
        <div className="mt-3 space-y-2 text-xs p-3 rounded-lg bg-muted/30">
          {context.orderNumber && (
            <div className="flex justify-between">
              <span className="font-medium">Order Number:</span>
              <span className="text-foreground">{context.orderNumber}</span>
            </div>
          )}

          {context.customerName && (
            <div className="flex justify-between">
              <span className="font-medium">Customer:</span>
              <span className="text-foreground">{context.customerName}</span>
            </div>
          )}

          {context.email && (
            <div className="flex justify-between">
              <span className="font-medium">Email:</span>
              <span className="text-foreground">{context.email}</span>
            </div>
          )}

          {context.phone && (
            <div className="flex justify-between">
              <span className="font-medium">Phone:</span>
              <span className="text-foreground">{context.phone}</span>
            </div>
          )}

          {context.issueDescription && (
            <div className="space-y-1">
              <span className="font-medium block">Issue:</span>
              <p className="text-foreground italic">{context.issueDescription}</p>
            </div>
          )}

          <div className="flex justify-between pt-2 border-t">
            <span className="font-medium">Flow State:</span>
            <span className="inline-block px-2 py-1 rounded bg-primary/20 text-primary text-xs font-medium">
              {context.state?.replace(/_/g, " ").toUpperCase()}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
