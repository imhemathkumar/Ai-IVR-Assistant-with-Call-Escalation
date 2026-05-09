"use client"

import { useEffect, useRef, useState } from "react"
import { Phone, PhoneOff, Mic, MicOff, Volume2, VolumeX, KeyboardIcon } from "lucide-react"
import { CallKeypad } from "./call-keypad"

type SimpleCallInterfaceProps = {
  isOpen: boolean
  onClose: () => void
  sessionId: string
  userLanguage: string
  initialIssue: string
}

const FLASK_URL = process.env.NEXT_PUBLIC_FLASK_URL || "http://localhost:5000"

export function SimpleCallInterface({ isOpen, onClose, sessionId, userLanguage }: SimpleCallInterfaceProps) {
  const [callActive, setCallActive] = useState(true)
  const [callDuration, setCallDuration] = useState(0)
  const [isMuted, setIsMuted] = useState(false)
  const [speakerOn, setSpeakerOn] = useState(true)
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [showKeypad, setShowKeypad] = useState(false)
  const [capturedPhone, setCapturedPhone] = useState("")
  const [connectionStatus, setConnectionStatus] = useState<
    "connecting" | "connected" | "listening" | "processing" | "speaking" | "ended"
  >("connecting")

  const audioRef = useRef<HTMLAudioElement>(null)
  const recognitionRef = useRef<any>(null)
  const durationInterval = useRef<NodeJS.Timeout | null>(null)
  const callEndedRef = useRef(false)

  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio()
    }
  }, [])

  function formatDuration(seconds: number): string {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
  }

  async function playTTS(text: string): Promise<void> {
    if (callEndedRef.current) return

    setIsSpeaking(true)
    setConnectionStatus("speaking")

    try {
      const response = await fetch(`${FLASK_URL}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          language: userLanguage.split("-")[0] || "en",
        }),
      })

      if (!response.ok) {
        console.error("[v0] TTS error:", response.status)
        setIsSpeaking(false)
        setConnectionStatus("listening")
        return
      }

      const audioData = await response.arrayBuffer()
      const blob = new Blob([audioData], { type: "audio/mpeg" })
      const url = URL.createObjectURL(blob)

      if (audioRef.current) {
        audioRef.current.src = url
        audioRef.current.volume = speakerOn ? 1 : 0.3
        await audioRef.current.play()

        audioRef.current.onended = () => {
          URL.revokeObjectURL(url)
          setIsSpeaking(false)
          if (!callEndedRef.current) {
            setConnectionStatus("listening")
            startListening()
          }
        }
      }
    } catch (err) {
      console.error("[v0] TTS playback error:", err)
      setIsSpeaking(false)
      setConnectionStatus("listening")
    }
  }

  async function getAgentResponse(userMessage: string): Promise<string> {
    try {
      const response = await fetch(`${FLASK_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage,
          sessionId,
          language: userLanguage,
        }),
      })

      if (!response.ok) {
        console.error("[v0] Agent error:", response.status)
        return "Sorry, I did not understand. Could you please repeat?"
      }

      const data = await response.json()
      return data.reply || "I'm here to help. Please tell me more."
    } catch (err) {
      console.error("[v0] Agent request failed:", err)
      return "There was a connection issue. Please try again."
    }
  }

  function isAskingForPhone(text: string): boolean {
    const phoneKeywords = ["phone", "number", "contact", "digit", "फोन", "नंबर", "సంఖ్య", "ఫోన్", "எண்", "தொலைபேசி"]
    return phoneKeywords.some((kw) => text.toLowerCase().includes(kw))
  }

  function detectLanguage(text: string): string {
    if (/[\u0900-\u097F]/.test(text)) return "hi"
    if (/[\u0C00-\u0C7F]/.test(text)) return "te"
    if (/[\u0B80-\u0BFF]/.test(text)) return "ta"
    return "en"
  }

  function startListening() {
    if (callEndedRef.current || isMuted || !callActive) return

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) return

    const recognition = new SpeechRecognition()
    recognition.lang = userLanguage
    recognition.continuous = false
    recognition.interimResults = false

    recognition.onstart = () => {
      if (!callEndedRef.current) {
        setIsListening(true)
        setConnectionStatus("listening")
      }
    }

    recognition.onresult = (event: any) => {
      let transcript = ""
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          transcript += event.results[i][0].transcript
        }
      }

      if (transcript.trim()) {
        setIsListening(false)
        handleUserInput(transcript)
      }
    }

    recognition.onerror = () => {
      setIsListening(false)
    }

    recognition.onend = () => {
      setIsListening(false)
      if (!callEndedRef.current && callActive) {
        setTimeout(() => startListening(), 500)
      }
    }

    recognitionRef.current = recognition
    recognition.start()
  }

  async function handleUserInput(input: string) {
    if (callEndedRef.current) return

    setConnectionStatus("processing")

    const agentResponse = await getAgentResponse(input)
    const shouldShowKeypad = isAskingForPhone(agentResponse)

    if (shouldShowKeypad) {
      setShowKeypad(true)
    }

    if (!callEndedRef.current) {
      await playTTS(agentResponse)
    }
  }

  function handleKeypadInput(digit: string) {
    setCapturedPhone((prev) => prev + digit)

    // Play DTMF tone
    playDTMFTone(digit)
  }

  function playDTMFTone(digit: string) {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    const frequencies: Record<string, [number, number]> = {
      "1": [697, 1209],
      "2": [697, 1336],
      "3": [697, 1477],
      "4": [770, 1209],
      "5": [770, 1336],
      "6": [770, 1477],
      "7": [852, 1209],
      "8": [852, 1336],
      "9": [852, 1477],
      "0": [941, 1336],
      "*": [941, 1209],
      "#": [941, 1477],
    }

    const [f1, f2] = frequencies[digit] || [0, 0]
    if (f1 === 0) return

    const now = audioContext.currentTime
    const osc1 = audioContext.createOscillator()
    const osc2 = audioContext.createOscillator()
    const gain = audioContext.createGain()

    osc1.frequency.value = f1
    osc2.frequency.value = f2
    gain.gain.setValueAtTime(0.1, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1)

    osc1.connect(gain)
    osc2.connect(gain)
    gain.connect(audioContext.destination)

    osc1.start(now)
    osc2.start(now)
    osc1.stop(now + 0.1)
    osc2.stop(now + 0.1)
  }

  function toggleMute() {
    setIsMuted((prev) => !prev)
    if (!isMuted && recognitionRef.current) {
      recognitionRef.current.stop()
      setIsListening(false)
    }
  }

  function toggleSpeaker() {
    setSpeakerOn((prev) => !prev)
    if (audioRef.current) {
      audioRef.current.volume = !speakerOn ? 1 : 0.3
    }
  }

  function submitPhoneNumber() {
    if (capturedPhone.length > 0) {
      setShowKeypad(false)
      handleUserInput(`My phone number is ${capturedPhone}`)
      setCapturedPhone("")
    }
  }

  function endCall() {
    callEndedRef.current = true
    setCallActive(false)
    setConnectionStatus("ended")

    if (recognitionRef.current) {
      recognitionRef.current.stop()
    }
    if (audioRef.current) {
      audioRef.current.pause()
    }
    if (durationInterval.current) {
      clearInterval(durationInterval.current)
    }

    setTimeout(() => onClose(), 1000)
  }

  useEffect(() => {
    if (!isOpen) return

    setConnectionStatus("connected")
    playTTS("Hello! I am your support agent. How can I help you today?")
    startListening()

    durationInterval.current = setInterval(() => {
      setCallDuration((prev) => prev + 1)
    }, 1000)

    return () => {
      if (durationInterval.current) clearInterval(durationInterval.current)
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-gradient-to-b from-slate-900 to-slate-950 rounded-2xl shadow-2xl overflow-hidden md:max-h-screen flex flex-col">
        {/* Header */}
        <div className="bg-black/40 border-b border-slate-800 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-sm text-slate-400">
                {connectionStatus === "connecting" && "Connecting..."}
                {connectionStatus === "connected" && "Connected"}
                {connectionStatus === "listening" && "Listening"}
                {connectionStatus === "processing" && "Processing"}
                {connectionStatus === "speaking" && "Speaking"}
                {connectionStatus === "ended" && "Call Ended"}
              </span>
            </div>
            <span className="text-xs text-slate-500 font-mono">{formatDuration(callDuration)}</span>
          </div>
        </div>

        {/* Main Display */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-8 gap-6 overflow-y-auto min-h-0">
          {/* Animated Avatar */}
          <div
            className={`w-24 h-24 rounded-full flex items-center justify-center transition-all ${
              isSpeaking
                ? "bg-gradient-to-br from-blue-500 to-cyan-400 shadow-lg shadow-blue-500/50 scale-110"
                : isListening
                  ? "bg-gradient-to-br from-green-500 to-emerald-400 shadow-lg shadow-green-500/50"
                  : "bg-gradient-to-br from-slate-700 to-slate-600"
            }`}
          >
            <Phone className="w-12 h-12 text-white" />
          </div>

          {/* Status Text */}
          <div className="text-center">
            <h2 className="text-xl font-bold text-white mb-2">Support Agent</h2>
            <p className="text-3xl font-mono font-bold text-blue-400">{formatDuration(callDuration)}</p>
          </div>

          {/* Keypad Section - Auto-show when asking for phone */}
          {showKeypad && (
            <div className="w-full border-t border-slate-700 pt-4 mt-4 space-y-3">
              <div className="text-center">
                <p className="text-xs text-slate-400 mb-2">Enter your phone number:</p>
                <div className="text-lg font-mono text-green-400 h-6 tracking-widest">
                  {capturedPhone || "•••••••••••"}
                </div>
              </div>

              {/* Compact Keypad */}
              <CallKeypad onDTMFInput={handleKeypadInput} isActive={callActive} />

              {/* Keypad Control Buttons */}
              <div className="flex gap-2 justify-center flex-wrap">
                <button
                  onClick={() => setCapturedPhone(capturedPhone.slice(0, -1))}
                  disabled={capturedPhone.length === 0}
                  className="px-3 py-1.5 text-xs rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-300 font-medium"
                >
                  Backspace
                </button>
                <button
                  onClick={submitPhoneNumber}
                  disabled={capturedPhone.length === 0}
                  className="px-3 py-1.5 text-xs rounded bg-green-700 hover:bg-green-600 disabled:opacity-50 text-green-100 font-medium"
                >
                  Submit
                </button>
                <button
                  onClick={() => {
                    setShowKeypad(false)
                    setCapturedPhone("")
                  }}
                  className="px-3 py-1.5 text-xs rounded bg-slate-700 hover:bg-slate-600 text-slate-300 font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Call Controls */}
        <div className="bg-black/60 border-t border-slate-800 px-4 py-4">
          <div className="flex items-center justify-center gap-3 flex-wrap">
            {/* Mute Button */}
            <button
              onClick={toggleMute}
              disabled={connectionStatus === "ended"}
              className={`p-3 rounded-full transition-all ${
                isMuted
                  ? "bg-red-900/40 border border-red-500 text-red-400 hover:bg-red-900/60"
                  : "bg-slate-700/60 border border-slate-600 text-slate-300 hover:bg-slate-700"
              }`}
              aria-label="Toggle mute"
            >
              {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {/* Speaker Button */}
            <button
              onClick={toggleSpeaker}
              disabled={connectionStatus === "ended"}
              className={`p-3 rounded-full transition-all ${
                speakerOn
                  ? "bg-green-900/40 border border-green-500 text-green-400 hover:bg-green-900/60"
                  : "bg-slate-700/60 border border-slate-600 text-slate-300 hover:bg-slate-700"
              }`}
              aria-label="Toggle speaker"
            >
              {speakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>

            {/* Keypad Toggle Button */}
            <button
              onClick={() => setShowKeypad(!showKeypad)}
              disabled={connectionStatus === "ended"}
              className={`p-3 rounded-full transition-all ${
                showKeypad
                  ? "bg-blue-900/40 border border-blue-500 text-blue-400 hover:bg-blue-900/60"
                  : "bg-slate-700/60 border border-slate-600 text-slate-300 hover:bg-slate-700"
              }`}
              aria-label="Toggle keypad"
            >
              <KeyboardIcon className="w-5 h-5" />
            </button>

            {/* End Call Button */}
            <button
              onClick={endCall}
              className="p-3 rounded-full bg-red-600/80 border border-red-500 text-white hover:bg-red-700 transition-all ml-2"
              aria-label="End call"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
