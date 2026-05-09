import "server-only"
import { NextResponse } from "next/server"
import { openai } from "@ai-sdk/openai"
import { generateText } from "ai"
import type { AgentConversation } from "@/lib/escalation/types"

export type CallResponse = {
  text: string
  resolved: boolean
  source: "dataset" | "openai" | "fallback"
  confidence: number
}

const LANGUAGE_MAPPING: Record<string, string> = {
  "en-US": "en",
  "hi-IN": "hi",
  "te-IN": "te",
  "ta-IN": "ta",
}

const FALLBACK_RESPONSES: Record<string, string> = {
  en: "I understand your concern. Let me help you with that.",
  hi: "मैं आपकी समस्या समझ गया हूँ। आपकी मदद करने दीजिए।",
  te: "మీ సమస్యను నేను అర్థం చేసుకున్నాను. మీకు సహాయం చేస్తాను.",
  ta: "உங்கள் சிக்கலை நான் புரிந்துகொண்டேன். உங்களுக்கு உதவுகிறேன்.",
}

async function queryDataset(
  query: string,
  language: string,
  options: { datasetOnly?: boolean; timeout?: number } = {},
): Promise<{ text: string; confidence: number; source: "dataset" } | null> {
  try {
    const flaskUrl =
      process.env.NEXT_PUBLIC_FLASK_URL || "http://localhost:8000"

    const controller = new AbortController()
    const timeout = options.timeout || 5000
    const timeoutId = setTimeout(() => controller.abort(), timeout)

    console.log("[v0] Querying dataset:", { query: query.substring(0, 50), language, datasetOnly: options.datasetOnly })

    const response = await fetch(`${flaskUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: query,
        language: language,
        forceReplyLanguage: true,
        ...(options.datasetOnly && { datasetOnly: true }),
      }),
      signal: controller.signal,
    })

    clearTimeout(timeoutId)

    if (!response.ok) {
      console.warn("[v0] Dataset query returned status:", response.status)
      return null
    }

    const data: any = await response.json()
    const answer = data.reply || data.answer || data.response || ""
    const confidence = data.confidence ?? (answer ? 0.8 : 0)

    console.log("[v0] Dataset response:", { 
      answer: answer.substring(0, 50), 
      confidence,
      source: data.responseSource || "dataset"
    })

    // Accept responses even with lower confidence in dataset-only mode
    const minConfidence = options.datasetOnly ? 0.1 : 0.3
    if (answer && confidence >= minConfidence) {
      return { text: answer, confidence, source: "dataset" }
    }

    return null
  } catch (error) {
    console.error("[v0] Dataset query error:", error)
    return null
  }
}

async function generateOpenAIResponse(
  conversation: AgentConversation[] = [],
  language: string,
  userQuery: string,
): Promise<string> {
  const langKey = (language.split("-")[0].toLowerCase() || "en") as
    | "en"
    | "hi"
    | "te"
    | "ta"

  console.log("[v0] Generating OpenAI response for language:", langKey)

  const systemPrompts: Record<string, string> = {
    en: "You are a helpful customer support AI assistant for a call center. Keep responses short (1–2 sentences). Do NOT ask for order numbers or personal identifiers.",
    hi: "आप एक सहायक ग्राहक सहायता AI सहायक हैं। प्रतिक्रिया संक्षिप्त रखें और केवल हिंदी में जवाब दें। ऑर्डर नंबर न मांगें।",
    te: "మీరు ఒక సహాయక కస్టమర్ సపోర్ట్ AI సహాయకుడు. సంక్షిప్తంగా సమాధానం ఇవ్వండి మరియు తెలుగులో మాత్రమే సమాధానం ఇవ్వండి. ఆర్డర్ నంబర్ కోసం అడవద్దు.",
    ta: "நீங்கள் ஒரு உதவிகரமான வாடிக்கையாளர் ஆதரவு AI உதவியாளர். சுருக்கமாக பதிலளிக்கவும் மற்றும் தமிழ் மொழியில் மட்டுமே பதிலளிக்கவும். ஆர்டர் எண்ணைக் கேட்க வேண்டாம்.",
  }

  const conversationText = conversation
    .slice(-6)
    .map(
      (msg) =>
        `${msg.role === "user" ? "User" : "Assistant"}: ${msg.content}`,
    )
    .join("\n")

  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OpenAI API key not configured")
  }

  const systemPrompt = systemPrompts[langKey] || systemPrompts.en
  const prompt = `${conversationText}\nUser: ${userQuery}\nAssistant:`

  console.log("[v0] OpenAI request - Language:", langKey, "Prompt:", prompt.substring(0, 100))

  const result = await generateText({
    model: openai("gpt-4o-mini"),
    system: systemPrompt,
    prompt: prompt,
    temperature: 0.5,
  })

  if (!result.text?.trim()) {
    throw new Error("Empty OpenAI response")
  }

  console.log("[v0] OpenAI response:", result.text.substring(0, 100))
  return result.text.trim()
}

export async function POST(req: Request) {
  let requestLanguage = "en-US"

  try {
    const body = await req.json()

    const {
      conversation = [],
      language = "en-US",
      userMessage = "",
    } = body as {
      conversation: AgentConversation[]
      language?: string
      userMessage?: string
    }

    requestLanguage = language

    const fallbackLang = LANGUAGE_MAPPING[language] || "en"

    let response: CallResponse = {
      text: FALLBACK_RESPONSES[fallbackLang] || FALLBACK_RESPONSES.en,
      source: "openai",
      resolved: false,
      confidence: 0.5,
    }

    // PRIMARY: Try OpenAI first for better conversational responses
    console.log("[v0] Call escalation - primary OpenAI generation")
    try {
      const text = await generateOpenAIResponse(
        conversation,
        language,
        userMessage,
      )

      response = {
        text,
        source: "openai",
        resolved: false,
        confidence: 0.85,
      }

      return NextResponse.json(response, { status: 200 })
    } catch (error) {
      console.warn("[v0] OpenAI generation failed, trying dataset fallback:", error)
    }

    // SECONDARY: If OpenAI fails, check dataset for matched queries only
    if (userMessage.trim()) {
      console.log("[v0] OpenAI failed, attempting dataset fallback for user message:", userMessage.substring(0, 60))
      const datasetResult = await queryDataset(userMessage, language, { 
        datasetOnly: false,
        timeout: 5000 
      })

      // Only use dataset if high confidence match (matched query)
      if (datasetResult && datasetResult.confidence > 0.4) {
        console.log("[v0] Using high-confidence dataset response:", datasetResult.confidence)
        return NextResponse.json(
          {
            text: datasetResult.text,
            source: "dataset",
            resolved: false,
            confidence: datasetResult.confidence,
          },
          { status: 200 },
        )
      }
    }

    // Fallback if both primary and secondary fail
    console.log("[v0] Both OpenAI and dataset failed, using fallback response")
    response = {
      text: FALLBACK_RESPONSES[fallbackLang] || FALLBACK_RESPONSES.en,
      source: "fallback",
      resolved: false,
      confidence: 0.3,
    }

    return NextResponse.json(response, { status: 200 })
  } catch {
    const fallbackLang = LANGUAGE_MAPPING[requestLanguage] || "en"

    return NextResponse.json(
      {
        text: FALLBACK_RESPONSES[fallbackLang] || FALLBACK_RESPONSES.en,
        source: "openai",
        resolved: false,
        confidence: 0.3,
      },
      { status: 200 },
    )
  }
}
