// Visual indicator for escalation system status
"use client"
import { Badge } from "@/components/ui/badge"

type IndicatorStatus = "idle" | "escalating" | "connected" | "error"

export function EscalationStatusIndicator({
  status = "idle",
  message,
}: {
  status?: IndicatorStatus
  message?: string
}) {
  const getStatusColor = () => {
    switch (status) {
      case "escalating":
        return "bg-yellow-100 text-yellow-800 animate-pulse"
      case "connected":
        return "bg-green-100 text-green-800"
      case "error":
        return "bg-red-100 text-red-800"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  const getStatusLabel = () => {
    switch (status) {
      case "escalating":
        return "Connecting to agent..."
      case "connected":
        return "Live agent connected"
      case "error":
        return "Connection issue"
      default:
        return "Ready for support"
    }
  }

  return (
    <div className="flex items-center gap-2">
      <div className={`h-2 w-2 rounded-full ${getStatusColor()}`} />
      <Badge variant="secondary" className={getStatusColor()}>
        {message || getStatusLabel()}
      </Badge>
    </div>
  )
}
