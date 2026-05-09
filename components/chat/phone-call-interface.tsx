"use client"

import type { SupportTicket } from "@/lib/escalation/escalation-service"
import { EnhancedPhoneCallInterface } from "./enhanced-phone-call-interface"

type PhoneCallInterfaceProps = {
  isOpen: boolean
  onClose: () => void
  sessionId: string
  userLanguage: string
  initialIssue: string
  conversationHistory: any[]
  onResolved?: (ticket: SupportTicket) => void
  onUnresolved?: (ticket: SupportTicket) => void
}

export function PhoneCallInterface(props: PhoneCallInterfaceProps) {
  return <EnhancedPhoneCallInterface {...props} />
}
