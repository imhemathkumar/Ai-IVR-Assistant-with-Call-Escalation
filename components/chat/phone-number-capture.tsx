"use client"

import { useState } from "react"
import { Delete, RotateCcw } from "lucide-react"

type PhoneNumberCaptureProps = {
  onNumberCapture: (phoneNumber: string) => void
  language: string
  isActive: boolean
}

export function PhoneNumberCapture({ onNumberCapture, language, isActive }: PhoneNumberCaptureProps) {
  const [displayNumber, setDisplayNumber] = useState<string>("")

  const handleKeypadInput = (digit: string) => {
    if (!isActive) return

    setDisplayNumber((prev) => {
      const newNumber = prev + digit
      if (newNumber.length >= 10) {
        onNumberCapture(newNumber)
      }
      return newNumber
    })
  }

  const handleClear = () => {
    setDisplayNumber("")
  }

  const handleBackspace = () => {
    setDisplayNumber((prev) => prev.slice(0, -1))
  }

  const placeholderMessages: Record<string, string> = {
    "hi-IN": "फोन नंबर दर्ज करें",
    "te-IN": "ఫోన్ నంబర్‌ను నమోదు చేయండి",
    "ta-IN": "ফোন நंबर दर्ज करें",
    "en-US": "Enter Phone Number",
  }

  const placeholder = Object.values(placeholderMessages).includes(language)
    ? placeholderMessages[language as keyof typeof placeholderMessages]
    : placeholderMessages["en-US"]

  return (
    <div className="w-full space-y-4">
      <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
        <div className="text-xs text-slate-400 mb-2">{placeholder}</div>
        <div className="text-2xl font-mono text-blue-400 tracking-widest min-h-8 break-all">
          {displayNumber || "•••••••••••"}
        </div>
      </div>

      <div className="flex gap-2 justify-center">
        <button
          onClick={handleBackspace}
          disabled={!displayNumber || !isActive}
          className="px-4 py-2 rounded-lg bg-slate-700 text-slate-300 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          aria-label="Backspace"
        >
          <Delete className="w-4 h-4" />
          Backspace
        </button>
        <button
          onClick={handleClear}
          disabled={!displayNumber || !isActive}
          className="px-4 py-2 rounded-lg bg-red-900/30 text-red-400 hover:bg-red-900/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          aria-label="Clear"
        >
          <RotateCcw className="w-4 h-4" />
          Clear
        </button>
      </div>
    </div>
  )
}
