export type Message = {
  id: string
  role: "user" | "assistant"
  content: string
  language?: string
  flowType?: string
}

export type ChatSession = {
  id: string
  title: string
  createdAt: number
}
