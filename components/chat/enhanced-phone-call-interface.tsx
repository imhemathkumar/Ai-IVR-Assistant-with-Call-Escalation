"use client"

import { useEffect, useRef, useState } from "react"
import { PhoneOff, Mic, MicOff, Volume2, Pause, Play, Keyboard } from "lucide-react"
import type { AgentConversation } from "@/lib/escalation/types"
import { EscalationService, type SupportTicket } from "@/lib/escalation/escalation-service"
import { getVoiceLanguageCode } from "@/lib/escalation/language-support"
import { useSpeechRecognition } from "@/hooks/use-speech-recognition"
import { FLASK_URL } from "@/lib/text-to-speech" // Import FLASK_URL from text-to-speech
import { CallKeypad } from "./call-keypad"
import { PhoneNumberCapture } from "./phone-number-capture"

type EnhancedPhoneCallInterfaceProps = {
  isOpen: boolean
  onClose: () => void
  sessionId: string
  userLanguage: string
  initialIssue: string
  conversationHistory: any[]
  onResolved?: (ticket: SupportTicket) => void
  onUnresolved?: (ticket: SupportTicket) => void
}

type AgentApiResponse = {
  text: string
  resolved: boolean
  confidence: number
  nextAction?: "continue" | "create_ticket" | "end_session"
}

async function callAgent(conversation: AgentConversation[], language: string): Promise<AgentApiResponse> {
  try {
    // Get the last user message
    const userMessage = conversation
      .filter((msg) => msg.role === "user")
      .pop()?.content || ""

    console.log("[v0] ===== AGENT CALL START =====")
    console.log("[v0] Calling process endpoint with message:", userMessage)
    console.log("[v0] Language:", language)
    console.log("[v0] Endpoint:", "/api/call/process")

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 10000) // 10 second timeout

    const res = await fetch("/api/call/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversation,
        language,
        userMessage,
      }),
      signal: controller.signal,
    })

    clearTimeout(timeoutId)

    if (!res.ok) {
      console.warn("[v0] Call API returned non-ok status:", res.status)
      // Even if status is not ok, try to parse JSON response
      try {
        const data = await res.json()
        if (data.text) {
          console.log("[v0] Got response despite status code:", res.status)
          return {
            text: data.text,
            resolved: data.resolved || false,
            confidence: data.confidence || 0.5,
            nextAction: "continue",
          }
        }
      } catch {
        console.warn("[v0] Could not parse error response")
      }
      throw new Error(`Call API error: ${res.status}`)
    }

    const data = await res.json()
    console.log("[v0] Response from", data.source, ":", data.text)

    if (!data.text) {
      console.warn("[v0] Response has no text, using fallback")
      return {
        text: "I understand. Please continue.",
        resolved: data.resolved || false,
        confidence: 0.5,
        nextAction: "continue",
      }
    }

    console.log("[v0] ===== AGENT CALL END (SUCCESS) =====")
    return {
      text: data.text,
      resolved: data.resolved || false,
      confidence: data.confidence || 0.5,
      nextAction: "continue",
    }
  } catch (error) {
    console.error("[v0] ===== AGENT CALL END (ERROR) =====")
    console.error("[v0] callAgent error:", error instanceof Error ? error.message : String(error))
    
    // Handle AbortError (timeout)
    if (error instanceof Error && error.name === "AbortError") {
      console.warn("[v0] Request timeout, using fallback response")
      return {
        text: "The response took too long. Let me try again.",
        resolved: false,
        confidence: 0.2,
        nextAction: "continue",
      }
    }
    
    // Handle network errors
    if (error instanceof TypeError && error.message.includes("Failed to fetch")) {
      console.warn("[v0] Network error, using fallback response")
      return {
        text: "I'm having network issues, but I'm still listening. Please try again.",
        resolved: false,
        confidence: 0.3,
        nextAction: "continue",
      }
    }
    
    // Return a generic fallback response for other errors
    console.warn("[v0] Unknown error, using fallback response")
    return {
      text: "I encountered an issue processing your request. Please try again.",
      resolved: false,
      confidence: 0.2,
      nextAction: "continue",
    }
  }
}

function extractNumbers(text: string): string {
  const matches = text.match(/\d+/g)
  return matches ? matches.join("") : ""
}

export function EnhancedPhoneCallInterface({
  isOpen,
  onClose,
  sessionId,
  userLanguage,
  initialIssue,
  conversationHistory,
  onResolved,
  onUnresolved,
}: EnhancedPhoneCallInterfaceProps) {
  const [callActive, setCallActive] = useState(isOpen)
  const [callDuration, setCallDuration] = useState(0)
  const [isMuted, setIsMuted] = useState(false)
  const [isOnHold, setIsOnHold] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [ticket, setTicket] = useState<SupportTicket | null>(null)
  const [isResolved, setIsResolved] = useState(false)
  const [agentConversation, setAgentConversation] = useState<AgentConversation[]>([])
  const [connectionStatus, setConnectionStatus] = useState<
    "connecting" | "connected" | "listening" | "processing" | "speaking" | "on_hold" | "ended"
  >("connecting")
  const [showKeypad, setShowKeypad] = useState(false)
  const [askingForPhoneNumber, setAskingForPhoneNumber] = useState(false)
  const [capturedPhoneNumber, setCapturedPhoneNumber] = useState<string>("")
  const [showEndCallDialog, setShowEndCallDialog] = useState(false)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const durationInterval = useRef<NodeJS.Timeout | null>(null)
  const callEndedRef = useRef(false)
  const escalationService = useRef(new EscalationService())
  const speechProcessingRef = useRef(false)
  const recognitionRef = useRef<any>(null)
  const recognitionRestartTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const recognitionInitializedRef = useRef(false)
  const isRecognitionActiveRef = useRef(false)

  const voiceLanguageCode = getVoiceLanguageCode(userLanguage)

  // Initialize speech recognition with robust service
  const {
    isListening: srIsListening,
    startListening: srStart,
    stopListening: srStop,
    setOnResult,
    setOnError,
  } = useSpeechRecognition({
    language: voiceLanguageCode,
    continuous: true,
    interimResults: false,
    maxAlternatives: 1,
    enabled: callActive && !isOnHold && !isMuted,
  })

  // Setup speech recognition callbacks
  useEffect(() => {
    setOnResult((text: string) => {
      // CRITICAL: Prevent bot from recognizing its own voice
      if (callEndedRef.current || speechProcessingRef.current || isSpeaking) {
        console.log("[v0] Ignoring speech result (call ended, processing, or bot speaking):", {
          callEnded: callEndedRef.current,
          processing: speechProcessingRef.current,
          botSpeaking: isSpeaking,
        })
        return
      }

      console.log("[v0] Speech result received:", text)
      speechProcessingRef.current = true

      if (askingForPhoneNumber) {
        const numbers = extractNumbers(text)
        if (numbers.length >= 6) {
          setCapturedPhoneNumber(numbers)
          setAskingForPhoneNumber(false)
          setShowKeypad(false)
          handleUserSpeech(numbers).finally(() => {
            speechProcessingRef.current = false
          })
          return
        }
      }

      handleUserSpeech(text).finally(() => {
        speechProcessingRef.current = false
      })
    })

    setOnError((error: string) => {
      console.error("[v0] Speech recognition error:", error)
      if (error !== "no-speech") {
        setConnectionStatus("connected")
      }
    })
  }, [askingForPhoneNumber, isSpeaking])

  useEffect(() => {
    // Sync callActive with isOpen
    setCallActive(isOpen)
    
    if (!isOpen) {
      callEndedRef.current = true
      // Clean up audio and speech on close
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }
      if (audioRef.current) {
        try {
          audioRef.current.pause()
          audioRef.current.currentTime = 0
          audioRef.current.src = ""
        } catch {
          // Ignore errors
        }
      }
      srStop()
    } else {
      // Reset ended flag when opening
      callEndedRef.current = false
    }
  }, [isOpen, srStop])

  // Control listening based on call state with debouncing to prevent rapid cycles
  useEffect(() => {
    const timer = setTimeout(() => {
      if (callActive && !isMuted && !isOnHold && !isResolved) {
        console.log("[v0] Starting speech recognition")
        setIsListening(true)
        srStart()
      } else {
        console.log("[v0] Stopping speech recognition")
        setIsListening(false)
        srStop()
      }
    }, 100) // Small debounce to prevent rapid cycles

    return () => clearTimeout(timer)
  }, [callActive, isMuted, isOnHold, isResolved, srStart, srStop])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      callEndedRef.current = true
      srStop()
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }
      if (audioRef.current) {
        try {
          audioRef.current.pause()
          audioRef.current.currentTime = 0
          audioRef.current.src = ""
        } catch {
          // Ignore errors
        }
      }
      if (durationInterval.current) {
        clearInterval(durationInterval.current)
      }
    }
  }, [srStop])

  function speakMessage(message: string, callback?: () => void) {
    if (callEndedRef.current) {
      console.log("[v0] Skipping speak - call ended")
      if (callback) callback()
      return
    }

    console.log("[v0] ===== SPEAK MESSAGE =====")
    console.log("[v0] Message:", message)
    console.log("[v0] Language:", voiceLanguageCode)

    // CRITICAL: Stop speech recognition to prevent bot hearing itself
    console.log("[v0] Stopping speech recognition before bot speaks")
    srStop()
    isRecognitionActiveRef.current = false

    // Cancel any ongoing speech synthesis
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }

    // Stop and reset audio element
    if (audioRef.current) {
      try {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
      } catch {
        // Ignore errors
      }
    }

    setIsSpeaking(true)
    setConnectionStatus("speaking")

    // Use the imported FLASK_URL instead of redeclaring it
    const mapLang = (l: string) => {
      const ll = l.toLowerCase()
      if (ll.includes("hi")) return "hi"
      if (ll.includes("te")) return "te"
      if (ll.includes("ta")) return "ta"
      return "en"
    }
    const ttsLanguage = mapLang(userLanguage)

    console.log("[v0] Calling TTS endpoint:", `${FLASK_URL}/tts`)
    console.log("[v0] TTS request:", { text: message, language: ttsLanguage })

    fetch(`${FLASK_URL}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: message, language: ttsLanguage }),
    })
      .then((res) => {
        console.log("[v0] TTS response status:", res.status, res.statusText)
        if (res.ok) {
          return res.arrayBuffer()
        }
        throw new Error(`TTS failed with status ${res.status}`)
      })
      .then((audioBuffer) => {
        console.log("[v0] Audio buffer received:", audioBuffer.byteLength, "bytes")
        if (callEndedRef.current) {
          console.log("[v0] Call ended, skipping audio playback")
          setIsSpeaking(false)
          if (callback) callback()
          return
        }

        if (audioBuffer && audioBuffer.byteLength > 0) {
          try {
            console.log("[v0] Creating blob and playing audio...")
            const blob = new Blob([audioBuffer], { type: "audio/mpeg" })
            const url = URL.createObjectURL(blob)

            if (!audioRef.current) {
              audioRef.current = new Audio()
              // Mute audio capture to prevent feedback loop
              audioRef.current.crossOrigin = "anonymous"
            }

            const audio = audioRef.current
            
            audio.onloadedmetadata = () => {
              console.log("[v0] Audio loaded, playing...")
              audio.play().catch((err) => {
                if (err.name !== "AbortError") {
                  console.error("[v0] Audio playback error:", err)
                }
                setIsSpeaking(false)
                URL.revokeObjectURL(url)
                if (callback) callback()
              })
            }

            audio.onended = () => {
              console.log("[v0] Audio playback ended, bot finished speaking")
              URL.revokeObjectURL(url)
              setIsSpeaking(false)
              if (!callEndedRef.current) {
                setConnectionStatus("connected")
                // Resume speech recognition after bot finishes speaking
                console.log("[v0] Resuming speech recognition after bot finished")
                if (!isMuted && !isOnHold && !isResolved) {
                  srStart()
                  isRecognitionActiveRef.current = true
                }
              }
              if (callback) callback()
            }

            audio.onerror = () => {
              URL.revokeObjectURL(url)
              setIsSpeaking(false)
              if (callback) callback()
            }

            audio.src = url
          } catch (err) {
            console.error("[v0] Audio setup error:", err)
            setIsSpeaking(false)
            if (callback) callback()
          }
        } else {
          // Fallback to browser TTS
          console.log("[v0] No audio buffer received, using browser TTS fallback")
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            console.log("[v0] Using browser speech synthesis")
            const utterance = new SpeechSynthesisUtterance(message)
            utterance.lang = voiceLanguageCode
            utterance.rate = 1.0
            utterance.pitch = 1.0
            utterance.volume = 1.0

            utterance.onend = () => {
              setIsSpeaking(false)
              if (!callEndedRef.current) {
                setConnectionStatus("connected")
              }
              if (callback) callback()
            }

            utterance.onerror = () => {
              setIsSpeaking(false)
              if (callback) callback()
            }

            window.speechSynthesis.speak(utterance)
          } else {
            setIsSpeaking(false)
            if (callback) callback()
          }
        }
      })
      .catch((err) => {
        console.error("[v0] TTS error:", err)
        setIsSpeaking(false)
        if (callback) callback()
      })
  }

  useEffect(() => {
    if (!isOpen) return

    durationInterval.current = setInterval(() => {
      setCallDuration((prev) => prev + 1)
    }, 1000)

    // Speak greeting message
    const greetingMessages: Record<string, string> = {
      "hi-IN": "नमस्ते! आपकी समस्या के साथ मदद करने के लिए मैं यहाँ हूँ। कृपया अपनी समस्या बताएं।",
      "te-IN": "నమస్కారం! మీ సమస్యకు సహాయం చేయడానికి నేను ఇక్కడ ఉన్నాను. దయచేసి మీ సమస్యను చెప్పండి.",
      "ta-IN": "வணக்கம்! உங்கள் சிக்கலுக்கு உதவ நான் இங்கு உள்ளேன். தயவுசெய்து உங்கள் சிக்கலை சொல்லுங்கள்.",
      "en-US": "Hello! I'm here to help you with your issue. Please tell me what's wrong.",
    }

    const greeting = greetingMessages[voiceLanguageCode] || greetingMessages["en-US"]
    speakMessage(greeting, () => {
      setConnectionStatus("connected")
    })

    try {
      const newTicket = escalationService.current.createTicket({
        sessionId,
        userMessage: initialIssue,
        language: userLanguage,
        conversationHistory: conversationHistory || [],
        isManualEscalation: true,
      })
      setTicket(newTicket)
    } catch (err) {
      console.error("[v0] Failed to create ticket:", err)
    }

    return () => {
      if (durationInterval.current) {
        clearInterval(durationInterval.current)
      }
    }
  }, [isOpen, sessionId, initialIssue, userLanguage, voiceLanguageCode])



  async function handleUserSpeech(text: string) {
    if (callEndedRef.current || !text.trim()) {
      console.log("[v0] Skipping - call ended or empty text")
      return
    }

    console.log("[v0] ===== HANDLE USER SPEECH =====")
    console.log("[v0] Text received:", text)
    console.log("[v0] Call ended:", callEndedRef.current)
    console.log("[v0] Agent conversation length:", agentConversation.length)
    setConnectionStatus("processing")
    setIsListening(false)

    const userMsg: AgentConversation = {
      role: "user",
      content: text,
      language: userLanguage,
    }

    const newConversation = [...agentConversation, userMsg]
    setAgentConversation(newConversation)

    try {
      console.log("[v0] Calling agent endpoint...")
      const response = await callAgent(newConversation, userLanguage)
      console.log("[v0] Agent response received:", response)

      if (callEndedRef.current) return

      console.log("[v0] Agent response received:", response)

      const assistantMsg: AgentConversation = {
        role: "assistant",
        content: response.text,
        language: userLanguage,
      }

      setAgentConversation([...newConversation, assistantMsg])

      // Removed order number detection logic - bot will not ask for order numbers
      console.log("[v0] Order number detection removed - continuing conversation normally")

      if (response.resolved) {
        console.log("[v0] Issue marked as resolved")
        setIsResolved(true)
      }

      console.log("[v0] Speaking response:", response.text)
      speakMessage(response.text, () => {
        if (!callEndedRef.current && !isMuted && !isOnHold) {
          console.log("[v0] Response spoken, recognition will resume automatically")
          setConnectionStatus("listening")
        }
      })
    } catch (error) {
      console.error("[v0] Agent API error:", error)
      if (callEndedRef.current) return
      
      const errorMessages: Record<string, string> = {
        "hi-IN": "मुझे खेद है, कु�� गलत हुआ। कृपया फिर से कहें।",
        "te-IN": "క్షమించండి, ఏదో సమస్య ఏర్పడింది. దయచేసి మళ్లీ చెప్పండి.",
        "ta-IN": "மன்னிக்கவும், ஏதோ தவறு ஏற்பட்டது. தயவுசெய்து மீண்டும் சொல்லுங்கள்.",
        "en-US": "Something went wrong. Please try again.",
      }
      const errorMsg = errorMessages[voiceLanguageCode] || errorMessages["en-US"]
      
      speakMessage(errorMsg, () => {
        if (!callEndedRef.current) {
          console.log("[v0] Error message spoken, recognition will resume automatically")
          setConnectionStatus("listening")
        }
      })
    }
  }

  function handleDTMFInput(digit: string) {
    if (!callActive) return
    setCapturedPhoneNumber((prev) => {
      const newNumber = prev + digit
      if (newNumber.length >= 10) {
        setAskingForPhoneNumber(false)
        void handleUserSpeech(newNumber)
        return ""
      }
      return newNumber
    })
  }

  function handlePhoneNumberCapture(number: string) {
    setCapturedPhoneNumber(number)
    setAskingForPhoneNumber(false)
    setShowKeypad(false)
    void handleUserSpeech(number)
  }

  function toggleMute() {
    setIsMuted(!isMuted)
  }

  function toggleHold() {
    setIsOnHold(!isOnHold)
    if (!isOnHold) {
      setConnectionStatus("on_hold")
      srStop()
    } else {
      setConnectionStatus("connected")
      srStart()
    }
  }

  function requestEndCall() {
    setShowEndCallDialog(true)
  }

  function confirmEndCall() {
    setShowEndCallDialog(false)
    handleEndCall()
  }

  function cancelEndCall() {
    setShowEndCallDialog(false)
  }

  function handleEndCall() {
    callEndedRef.current = true
    setCallActive(false)
    setConnectionStatus("ended")

    try {
      srStop()
    } catch {}

    // Cancel all ongoing speech synthesis
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }

    // Stop and clean up audio
    if (audioRef.current) {
      try {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
        audioRef.current.src = ""
      } catch {
        // Ignore errors
      }
    }

    if (durationInterval.current) {
      clearInterval(durationInterval.current)
    }

    const goodbyeMessages: Record<string, Record<string, string>> = {
      resolved: {
        "hi-IN": "आपकी समस्या हल हो गई है। कॉल समाप्त किया जा रहा है। धन्यवाद!",
        "te-IN": "మీ సమస్య పరిష్కరించబడింది. కాల్ ముగుస్తోంది. ధన్యవాదాలు!",
        "ta-IN": "உங்கள் சிக்கல் தீர్க்கப்பட்டது. அழைப்பு முடிகிறது. நன்றி!",
        "en-US": "Your issue has been resolved. Ending the call. Thank you!",
      },
      unresolved: {
        "hi-IN": "कॉल समाप्त किया जा रहा है। आपका दिन शुभ हो!",
        "te-IN": "కాల్ ముగుస్తోంది. మీ రోజు శుభంగా గడవాలి!",
        "ta-IN": "அழைப்பு முடிకிறது. நல్ల நாள் வாழ్த்துகள்!",
        "en-US": "Ending the call. Have a great day!",
      },
    }

    const goodbye = isResolved
      ? goodbyeMessages.resolved[voiceLanguageCode as keyof typeof goodbyeMessages.resolved] ||
        goodbyeMessages.resolved["en-US"]
      : goodbyeMessages.unresolved[voiceLanguageCode as keyof typeof goodbyeMessages.unresolved] ||
        goodbyeMessages.unresolved["en-US"]

    speakMessage(goodbye, () => {
      if (ticket) {
        if (isResolved) {
          const resolvedTicket = escalationService.current.resolveTicket(
            ticket.id,
            agentConversation[agentConversation.length - 1]?.content || "Issue resolved during call",
            "manual",
          )
          if (resolvedTicket) {
            onResolved?.(resolvedTicket)
          }
        } else {
          const reopenedTicket = escalationService.current.reopenTicket(ticket.id)
          if (reopenedTicket) {
            onUnresolved?.(reopenedTicket)
          }
        }
      }

      setTimeout(() => {
        onClose()
      }, 500)
    })
  }

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }

  const getStatusText = (): string => {
    const statusMessages: Record<string, Record<string, string>> = {
      connecting: {
        "hi-IN": "जुड़ रहे हैं...",
        "te-IN": "కనెక్ట్ చేస్తున్నాను...",
        "ta-IN": "இணைக்கிறது...",
        "en-US": "Connecting...",
      },
      connected: {
        "hi-IN": "जुड़ा हुआ",
        "te-IN": "కనెక్ట్ చేయబడింది",
        "ta-IN": "இணைக்கப்பட்டுள்ளது",
        "en-US": "Connected",
      },
      listening: {
        "hi-IN": "सुन रहे हैं...",
        "te-IN": "వింటున్నాను...",
        "ta-IN": "கேட்கிறது...",
        "en-US": "Listening...",
      },
      processing: {
        "hi-IN": "प्रक्रिया जारी है...",
        "te-IN": "ప్రాసెస్ చేస్తున్నాను...",
        "ta-IN": "செயல்படுத்துகிறது...",
        "en-US": "Processing...",
      },
      speaking: {
        "hi-IN": "बोल रहे हैं...",
        "te-IN": "మాట్లాడుతున్నాను...",
        "ta-IN": "பேசுகிறது...",
        "en-US": "Speaking...",
      },
      on_hold: {
        "hi-IN": "प्रतीक्षा पर",
        "te-IN": "హోల్డ్ పై",
        "ta-IN": "நிறுத்தியிருக்கிறது",
        "en-US": "On Hold",
      },
      ended: {
        "hi-IN": "कॉल समाप्त",
        "te-IN": "కాల్ ఖతం",
        "ta-IN": "அழைப்பு முடிந்தது",
        "en-US": "Call Ended",
      },
    }

    return statusMessages[connectionStatus]?.[voiceLanguageCode] || statusMessages[connectionStatus]?.["en-US"] || ""
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      {showEndCallDialog && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-lg bg-slate-900 p-6 shadow-2xl border-2 border-red-500 mx-4">
            <h2 className="text-xl font-bold mb-4 text-white">
              {voiceLanguageCode === "hi-IN"
                ? "कॉल समाप्त करें?"
                : voiceLanguageCode === "te-IN"
                  ? "కాల్ ముగించాలా?"
                  : voiceLanguageCode === "ta-IN"
                    ? "அழைப்பை முடிக்கவா?"
                    : "End Call?"}
            </h2>
            <p className="text-slate-300 mb-6">
              {voiceLanguageCode === "hi-IN"
                ? "क्या आप वाकई इस कॉल को समाप्त करना चाहते हैं?"
                : voiceLanguageCode === "te-IN"
                  ? "మీరు నిజంగా ఈ కాల్‌ను ముగించాలనుకుంటున్నారా?"
                  : voiceLanguageCode === "ta-IN"
                    ? "இந்த அழைப்பை முடிக்க விரும்புகிறீர்களா?"
                    : "Are you sure you want to end this call?"}
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={cancelEndCall}
                className="px-6 py-2 rounded-md bg-slate-700 hover:bg-slate-600 text-white transition-colors"
              >
                {voiceLanguageCode === "hi-IN"
                  ? "नहीं"
                  : voiceLanguageCode === "te-IN"
                    ? "వద్దు"
                    : voiceLanguageCode === "ta-IN"
                      ? "இல்லை"
                      : "No"}
              </button>
              <button
                onClick={confirmEndCall}
                className="px-6 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white transition-colors"
              >
                {voiceLanguageCode === "hi-IN"
                  ? "हाँ, समाप्त करें"
                  : voiceLanguageCode === "te-IN"
                    ? "అవును, ముగించు"
                    : voiceLanguageCode === "ta-IN"
                      ? "ஆம், முடிக்கவும்"
                      : "Yes, End Call"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="w-full max-w-md h-screen max-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex flex-col overflow-hidden md:rounded-3xl md:h-auto md:max-h-[95vh] shadow-2xl">
        {/* Status Bar */}
        <div className="px-6 py-4 bg-black/40 border-b border-slate-800 flex items-center justify-between">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            {getStatusText()}
          </div>
          <div className="text-sm font-mono text-green-400">{formatDuration(callDuration)}</div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto px-6 py-8 space-y-6">
          {/* Agent Avatar */}
          <div className="flex flex-col items-center space-y-4">
            <div
              className={`relative w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300 ${
                isSpeaking
                  ? "bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 animate-pulse shadow-lg shadow-blue-500/50"
                  : isListening
                    ? "bg-gradient-to-br from-green-500 to-emerald-600 shadow-lg shadow-green-500/30"
                    : "bg-gradient-to-br from-slate-700 to-slate-800"
              }`}
            >
              <Volume2 className="w-16 h-16 text-white" />
              {isSpeaking && <div className="absolute inset-0 rounded-full border-4 border-white/30 animate-ping" />}
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-xl font-bold text-white">AI Support Agent</h3>
              <p className="text-sm text-slate-400">
                {isListening && "Listening to you..."}
                {isSpeaking && "Speaking..."}
                {connectionStatus === "processing" && "Thinking..."}
                {connectionStatus === "connected" && !isListening && !isSpeaking && "Ready to help"}
                {connectionStatus === "on_hold" && "On hold"}
              </p>
            </div>
          </div>

          {showKeypad && (
            <div className="w-full border-t border-slate-700 pt-6 mt-4">
              {askingForPhoneNumber ? (
                <div className="space-y-4">
                  <PhoneNumberCapture
                    onNumberCapture={handlePhoneNumberCapture}
                    language={userLanguage}
                    isActive={askingForPhoneNumber}
                  />
                  <div className="flex gap-2 justify-center">
                    <button
                      onClick={() => setShowKeypad(false)}
                      className="px-3 py-1 text-xs rounded-lg bg-slate-700 text-slate-300 hover:bg-slate-600"
                    >
                      Hide
                    </button>
                  </div>
                </div>
              ) : (
                <CallKeypad onDTMFInput={handleDTMFInput} isActive={callActive} />
              )}
            </div>
          )}

          
        </div>

        {/* Control Panel */}
        <div className="px-6 py-6 bg-black/40 border-t border-slate-800">
          <div className="flex items-center justify-center gap-4">
            {/* Mute Button */}
            <button
              onClick={toggleMute}
              className={`relative p-4 rounded-full transition-all duration-200 ${
                isMuted
                  ? "bg-red-900/30 border-2 border-red-500 text-red-400"
                  : "bg-slate-700/50 border-2 border-slate-600 text-white hover:bg-slate-700 hover:border-slate-500"
              }`}
              aria-label={isMuted ? "Unmute" : "Mute"}
              disabled={connectionStatus === "ended"}
            >
              {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>

            {/* Keypad Toggle */}
            <button
              onClick={() => setShowKeypad(!showKeypad)}
              className={`relative p-4 rounded-full transition-all duration-200 ${
                showKeypad
                  ? "bg-blue-900/30 border-2 border-blue-500 text-blue-400 hover:bg-blue-900/50"
                  : "bg-slate-700/50 border-2 border-slate-600 text-slate-300 hover:bg-slate-700 hover:border-slate-500"
              }`}
              aria-label="Toggle Keypad"
              disabled={connectionStatus === "ended"}
            >
              <Keyboard className="w-6 h-6" />
            </button>

            {/* End Call Button */}
            <button
              onClick={requestEndCall}
              className="relative p-5 rounded-full bg-gradient-to-br from-red-600 to-red-700 border-2 border-red-500 text-white hover:from-red-700 hover:to-red-800 transition-all duration-200 shadow-lg shadow-red-500/30"
              aria-label="End Call"
              disabled={connectionStatus === "ended"}
            >
              <PhoneOff className="w-7 h-7" />
            </button>

            {/* Hold Button */}
            <button
              onClick={toggleHold}
              className={`relative p-4 rounded-full transition-all duration-200 ${
                isOnHold
                  ? "bg-yellow-900/30 border-2 border-yellow-500 text-yellow-400"
                  : "bg-slate-700/50 border-2 border-slate-600 text-white hover:bg-slate-700 hover:border-slate-500"
              }`}
              aria-label={isOnHold ? "Resume" : "Hold"}
              disabled={connectionStatus === "ended"}
            >
              {isOnHold ? <Play className="w-6 h-6" /> : <Pause className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      <audio ref={audioRef} className="sr-only" />
    </div>
  )
}
