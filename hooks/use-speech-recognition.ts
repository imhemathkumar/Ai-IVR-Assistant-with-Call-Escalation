'use client';

import { useCallback, useEffect, useRef, useState } from "react"
import { SpeechRecognitionManager, type SpeechRecognitionConfig } from "@/lib/speech-recognition-service"

export type UseSpeechRecognitionOptions = {
  language: string
  continuous?: boolean
  interimResults?: boolean
  maxAlternatives?: number
  enabled?: boolean
}

export function useSpeechRecognition(options: UseSpeechRecognitionOptions) {
  const [isListening, setIsListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [transcript, setTranscript] = useState("")
  const managerRef = useRef<SpeechRecognitionManager | null>(null)
  const callbacksRef = useRef<{
    onResult?: (text: string) => void
    onError?: (error: string) => void
  }>({})

  // Initialize manager
  useEffect(() => {
    if (!options.enabled) return

    try {
      const config: SpeechRecognitionConfig = {
        language: options.language,
        continuous: options.continuous ?? true,
        interimResults: options.interimResults ?? false,
        maxAlternatives: options.maxAlternatives ?? 1,
        onStart: () => {
          console.log("[v0] Recognition started")
          setIsListening(true)
          setError(null)
        },
        onResult: (text: string) => {
          console.log("[v0] Recognition result:", text)
          setTranscript(text)
          callbacksRef.current.onResult?.(text)
        },
        onError: (errorCode: string) => {
          console.error("[v0] Recognition error:", errorCode)
          setError(errorCode)
          callbacksRef.current.onError?.(errorCode)
        },
        onEnd: () => {
          console.log("[v0] Recognition ended")
          setIsListening(false)
        },
      }

      managerRef.current = new SpeechRecognitionManager(config)
    } catch (e) {
      console.error("[v0] Failed to initialize speech recognition:", e)
      setError("not-supported")
    }

    return () => {
      managerRef.current?.destroy()
      managerRef.current = null
    }
  }, [options.enabled])

  // Update language
  useEffect(() => {
    if (managerRef.current) {
      managerRef.current.setLanguage(options.language)
    }
  }, [options.language])

  const startListening = useCallback(() => {
    if (managerRef.current) {
      console.log("[v0] Starting listening")
      managerRef.current.start()
    }
  }, [])

  const stopListening = useCallback(() => {
    if (managerRef.current) {
      console.log("[v0] Stopping listening")
      managerRef.current.stop()
    }
  }, [])

  const abortListening = useCallback(() => {
    if (managerRef.current) {
      console.log("[v0] Aborting listening")
      managerRef.current.abort()
    }
  }, [])

  const resetTranscript = useCallback(() => {
    setTranscript("")
  }, [])

  const setOnResult = useCallback((callback: (text: string) => void) => {
    callbacksRef.current.onResult = callback
  }, [])

  const setOnError = useCallback((callback: (error: string) => void) => {
    callbacksRef.current.onError = callback
  }, [])

  return {
    isListening,
    error,
    transcript,
    startListening,
    stopListening,
    abortListening,
    resetTranscript,
    setOnResult,
    setOnError,
    isSupported: managerRef.current !== null,
  }
}
