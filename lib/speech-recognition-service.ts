"use client"

/**
 * Robust Speech Recognition Service
 * Handles all speech recognition lifecycle with proper error recovery
 * and continuous listening support
 */

export type SpeechRecognitionConfig = {
  language: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onStart?: () => void
  onResult: (transcript: string) => void
  onError: (error: string) => void
  onEnd?: () => void
}

export class SpeechRecognitionManager {
  private recognition: any
  private config: SpeechRecognitionConfig
  private isListeningRef = false
  private processingRef = false
  private restartTimeoutRef: NodeJS.Timeout | null = null
  private lastResultTimeRef = 0
  private failureCountRef = 0
  private maxRetries = 3
  private startTimeoutRef: NodeJS.Timeout | null = null
  private lastStartAttemptRef = 0
  private minStartIntervalMs = 500 // Minimum time between start attempts

  constructor(config: SpeechRecognitionConfig) {
    if (!this.isSupported()) {
      throw new Error("Speech Recognition not supported in this browser")
    }

    this.config = config
    this.setupRecognition()
  }

  private isSupported(): boolean {
    if (typeof window === "undefined") return false
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    return !!SpeechRecognition
  }

  private setupRecognition(): void {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    this.recognition = new SpeechRecognition()

    // Configuration
    this.recognition.language = this.config.language
    this.recognition.continuous = this.config.continuous
    this.recognition.interimResults = this.config.interimResults
    this.recognition.maxAlternatives = this.config.maxAlternatives

    // Event handlers
    this.recognition.onstart = () => this.handleStart()
    this.recognition.onresult = (event: any) => this.handleResult(event)
    this.recognition.onerror = (event: any) => this.handleError(event)
    this.recognition.onend = () => this.handleEnd()
  }

  private handleStart(): void {
    console.log("[v0] Speech recognition started")
    this.isListeningRef = true
    this.lastResultTimeRef = Date.now()
    this.config.onStart?.()
  }

  private handleResult(event: any): void {
    // Prevent processing if already handling speech
    if (this.processingRef) {
      console.log("[v0] Already processing speech, ignoring result")
      return
    }

    let finalTranscript = ""

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript

      if (event.results[i].isFinal) {
        finalTranscript += transcript
      }
    }

    if (finalTranscript.trim().length > 0) {
      console.log("[v0] Final transcript received:", finalTranscript)
      this.lastResultTimeRef = Date.now()
      this.failureCountRef = 0 // Reset failures on successful result

      this.processingRef = true
      try {
        this.config.onResult(finalTranscript.trim())
      } finally {
        this.processingRef = false
      }
    }
  }

  private handleError(event: any): void {
    const errorCode = event.error

    // Silently ignore "aborted" errors - these are expected when we call stop()
    if (errorCode === "aborted") {
      console.log("[v0] Speech recognition aborted (expected from stop)")
      return
    }

    // "no-speech" is a normal timeout when the API doesn't detect speech
    // Automatically restart listening without reporting an error to the user
    if (errorCode === "no-speech") {
      console.log("[v0] No speech detected, restarting listening...")
      this.scheduleRestart(1000) // Wait 1 second before restarting
      return
    }

    console.error("[v0] Speech recognition error:", errorCode)

    // Determine if we should retry
    const shouldRetry = this.shouldRetryOnError(errorCode)

    if (shouldRetry && this.failureCountRef < this.maxRetries) {
      this.failureCountRef++
      console.log(`[v0] Retry attempt ${this.failureCountRef}/${this.maxRetries}`)
      this.scheduleRestart(500 * this.failureCountRef) // Exponential backoff
    } else {
      this.config.onError(errorCode)
    }
  }

  private shouldRetryOnError(errorCode: string): boolean {
    // Only retry on network errors
    // "no-speech" is a normal timeout condition and should not be reported as an error
    const retryableErrors = ["network"]
    return retryableErrors.includes(errorCode)
  }

  private handleEnd(): void {
    console.log("[v0] Speech recognition ended")
    this.isListeningRef = false

    // If continuous, restart listening
    if (this.config.continuous && !this.processingRef && this.failureCountRef < this.maxRetries) {
      this.scheduleRestart(800)
    } else {
      this.config.onEnd?.()
    }
  }

  public start(): void {
    if (this.isListeningRef) {
      console.log("[v0] Already listening, ignoring start request")
      return
    }

    // Debounce rapid start attempts
    const now = Date.now()
    const timeSinceLastStart = now - this.lastStartAttemptRef
    
    if (timeSinceLastStart < this.minStartIntervalMs) {
      console.log(`[v0] Start debounced - waiting ${this.minStartIntervalMs - timeSinceLastStart}ms`)
      this.clearStartTimeout()
      this.startTimeoutRef = setTimeout(() => {
        this.start()
      }, this.minStartIntervalMs - timeSinceLastStart)
      return
    }

    this.clearRestartTimeout()
    this.clearStartTimeout()
    this.lastStartAttemptRef = now
    this.failureCountRef = 0

    try {
      console.log("[v0] Starting speech recognition")
      this.recognition.start()
    } catch (e) {
      console.warn("[v0] Could not start recognition:", e)
    }
  }

  public stop(): void {
    this.clearRestartTimeout()
    this.isListeningRef = false
    try {
      this.recognition.stop()
    } catch (e) {
      console.warn("[v0] Could not stop recognition:", e)
    }
  }

  public abort(): void {
    this.clearRestartTimeout()
    this.isListeningRef = false
    try {
      this.recognition.abort()
    } catch (e) {
      console.warn("[v0] Could not abort recognition:", e)
    }
  }

  public setLanguage(language: string): void {
    this.config.language = language
    this.recognition.language = language
  }

  private scheduleRestart(delayMs: number): void {
    this.clearRestartTimeout()
    this.restartTimeoutRef = setTimeout(() => {
      if (!this.isListeningRef) {
        try {
          this.recognition.start()
        } catch (e) {
          console.warn("[v0] Failed to restart recognition:", e)
        }
      }
    }, delayMs)
  }

  private clearRestartTimeout(): void {
    if (this.restartTimeoutRef) {
      clearTimeout(this.restartTimeoutRef)
      this.restartTimeoutRef = null
    }
  }

  private clearStartTimeout(): void {
    if (this.startTimeoutRef) {
      clearTimeout(this.startTimeoutRef)
      this.startTimeoutRef = null
    }
  }

  public isListening(): boolean {
    return this.isListeningRef
  }

  public isProcessing(): boolean {
    return this.processingRef
  }

  public getFailureCount(): number {
    return this.failureCountRef
  }

  public resetFailureCount(): void {
    this.failureCountRef = 0
  }

  public destroy(): void {
    this.clearRestartTimeout()
    this.clearStartTimeout()
    this.abort()
    this.recognition = null
  }
}
