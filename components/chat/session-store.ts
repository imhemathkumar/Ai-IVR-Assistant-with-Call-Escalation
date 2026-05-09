// new: localStorage session/message store
"use client"

import { generateUUID } from "@/lib/utils"

export type ChatMessage = { id: string; role: "user" | "assistant" | "system"; content: string; createdAt: number }
export type ChatSession = { id: string; title: string; createdAt: number; updatedAt: number }

const SESSIONS_KEY = "cs_sessions_v1"
const MESSAGES_PREFIX = "cs_msgs_v1:"

export function getSessions(): ChatSession[] {
  if (typeof window === "undefined") return []
  try {
    return JSON.parse(localStorage.getItem(SESSIONS_KEY) || "[]")
  } catch {
    return []
  }
}

export function saveSessions(list: ChatSession[]) {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(list))
}

export function createSession(): ChatSession {
  const now = Date.now()
  const s: ChatSession = { id: generateUUID(), title: "New Chat", createdAt: now, updatedAt: now }
  const arr = getSessions()
  arr.unshift(s)
  saveSessions(arr)
  saveMessages(s.id, [])
  return s
}

export function getMessages(sessionId: string): ChatMessage[] {
  try {
    return JSON.parse(localStorage.getItem(MESSAGES_PREFIX + sessionId) || "[]")
  } catch {
    return []
  }
}
export function saveMessages(sessionId: string, msgs: ChatMessage[]) {
  localStorage.setItem(MESSAGES_PREFIX + sessionId, JSON.stringify(msgs))
}
export function appendMessage(sessionId: string, msg: ChatMessage) {
  const msgs = getMessages(sessionId)
  msgs.push(msg)
  saveMessages(sessionId, msgs)
  touchSession(sessionId)
}
export function setSessionTitle(sessionId: string, title: string) {
  const arr = getSessions()
  const idx = arr.findIndex((s) => s.id === sessionId)
  if (idx >= 0) {
    arr[idx] = { ...arr[idx], title, updatedAt: Date.now() }
    saveSessions(arr)
  }
}
export function touchSession(sessionId: string) {
  const arr = getSessions()
  const idx = arr.findIndex((s) => s.id === sessionId)
  if (idx >= 0) {
    arr[idx] = { ...arr[idx], updatedAt: Date.now() }
    saveSessions(arr)
  }
}
