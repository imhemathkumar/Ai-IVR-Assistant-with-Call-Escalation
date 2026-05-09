"use client"

import { useCallback, useState } from "react"
import { Volume2 } from "lucide-react"

type CallKeypadProps = {
  onDTMFInput: (digit: string) => void
  isActive: boolean
}

// DTMF frequencies for touch-tone phone sounds
const DTMF_FREQUENCIES: Record<string, [number, number]> = {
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

function generateDTMFTone(frequencies: [number, number], duration = 100): AudioBuffer | null {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    const sampleRate = audioContext.sampleRate
    const samples = Math.floor((duration / 1000) * sampleRate)
    const buffer = audioContext.createBuffer(1, samples, sampleRate)
    const data = buffer.getChannelData(0)

    const [freq1, freq2] = frequencies
    for (let i = 0; i < samples; i++) {
      const t = i / sampleRate
      const wave1 = Math.sin(2 * Math.PI * freq1 * t)
      const wave2 = Math.sin(2 * Math.PI * freq2 * t)
      data[i] = (wave1 + wave2) * 0.3 // Reduce amplitude to avoid clipping
    }

    return buffer
  } catch (err) {
    console.error("[v0] DTMF buffer creation error:", err)
    return null
  }
}

function playDTMFTone(digit: string) {
  const frequencies = DTMF_FREQUENCIES[digit]
  if (!frequencies) return

  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    const buffer = generateDTMFTone(frequencies, 100)
    if (!buffer) return

    const source = audioContext.createBufferSource()
    source.buffer = buffer
    source.connect(audioContext.destination)
    source.start(audioContext.currentTime)
  } catch (err) {
    console.error("[v0] DTMF tone error:", err)
  }
}

export function CallKeypad({ onDTMFInput, isActive }: CallKeypadProps) {
  const [pressedKey, setPressedKey] = useState<string | null>(null)

  const handleKeyPress = useCallback(
    (key: string) => {
      if (!isActive) return

      setPressedKey(key)
      playDTMFTone(key)
      onDTMFInput(key)

      setTimeout(() => setPressedKey(null), 150)
    },
    [isActive, onDTMFInput],
  )

  const keypadLayout = [
    ["1", "2", "3"],
    ["4", "5", "6"],
    ["7", "8", "9"],
    ["*", "0", "#"],
  ]

  return (
    <div className="w-full">
      <div className="mb-4 flex items-center gap-2 text-xs text-slate-400">
        <Volume2 className="w-3 h-3" />
        <span>DTMF Keypad</span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {keypadLayout.flat().map((key) => (
          <button
            key={key}
            onClick={() => handleKeyPress(key)}
            disabled={!isActive}
            className={`
              rounded-full font-bold text-lg p-4
              transition-all duration-150 transform
              ${
                pressedKey === key
                  ? "bg-blue-500 text-white scale-95 shadow-lg shadow-blue-500/50"
                  : isActive
                    ? "bg-slate-700 text-white hover:bg-slate-600 active:scale-95"
                    : "bg-slate-800 text-slate-500 cursor-not-allowed"
              }
              border-2 border-slate-600 hover:border-slate-500 disabled:border-slate-700
            `}
            aria-label={`Dial ${key}`}
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  )
}
