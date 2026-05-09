// lib/escalation/types.ts
export type AgentConversation = {
  role: "user" | "assistant"
  content: string
  language: string
}
