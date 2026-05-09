/**
 * Text-to-Speech Service
 * Converts text to audio using Flask backend with gTTS (Google Text-to-Speech)
 */

export const FLASK_URL = process.env.NEXT_PUBLIC_FLASK_URL || "http://localhost:8000"

export async function synthesizeVoice(text: string, language: string): Promise<ArrayBuffer | null> {
  try {
    const flaskUrl = FLASK_URL

    console.log("[v0] Synthesizing voice with Flask gTTS backend")
    console.log("[v0] Text:", text)
    console.log("[v0] Language:", language)
    console.log("[v0] Flask URL:", flaskUrl)

    // Call Flask backend TTS endpoint
    const response = await fetch(`${flaskUrl}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        language: getLanguageCodeForGTTS(language),
      }),
    })

    if (!response.ok) {
      console.warn("[v0] Flask TTS failed with status:", response.status)
      const errorText = await response.text()
      console.warn("[v0] Flask error:", errorText)
      return null
    }

    const arrayBuffer = await response.arrayBuffer()
    console.log("[v0] TTS audio received:", arrayBuffer.byteLength, "bytes")
    return arrayBuffer
  } catch (err) {
    console.error("[v0] TTS synthesis error:", err)
    return null
  }
}

function getLanguageCodeForGTTS(language: string): string {
  // gTTS uses language codes like 'en', 'hi', 'te', 'ta'
  const languageMap: Record<string, string> = {
    "en-US": "en",
    "en-GB": "en",
    "hi-IN": "hi",
    "te-IN": "te",
    "ta-IN": "ta",
  }
  return languageMap[language] || language.split("-")[0] || "en"
}
