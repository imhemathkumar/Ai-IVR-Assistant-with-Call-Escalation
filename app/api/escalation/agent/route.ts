import "server-only"
import { NextResponse } from "next/server"
import type { AgentConversation } from "@/lib/escalation/types"
import { openai } from "@ai-sdk/openai"
import { generateText } from "ai"

export type AgentResponse = {
  text: string
  resolved: boolean
  nextAction?: "continue" | "create_ticket" | "end_session"
  confidence: number
  responseSource?: "dataset" | "openai" | "error"
  autoSpeak?: boolean
}

const FLASK_URL = process.env.FLASK_SERVER_URL || "http://localhost:8000"

const LANGUAGE_PROMPTS = {
  en: {
    systemPrompt: `You are a professional customer support AI agent. Your goal is to resolve customer issues with empathy and efficiency. 
- Listen carefully to the customer's problem
- Provide clear, helpful solutions
- Be empathetic and professional
- If the issue is resolved, confirm with the customer
- If you cannot resolve it, acknowledge and provide next steps`,
  },
  hi: {
    systemPrompt: `आप एक पेशेवर ग्राहक सहायता एआई एजेंट हैं। आपका लक्ष्य ग्राहक समस्याओं को सहानुभूति और दक्षता के साथ हल करना है।
- ग्राहक की समस्या को ध्यान से सुनें
- स्पष्ट, सहायक समाधान प्रदान करें
- सहानुभूतिपूर्ण और पेशेवर रहें
- यदि समस्या हल हो गई है, तो ग्राहक से पुष्टि करें
- यदि आप इसे हल नहीं कर सकते, तो स्वीकार करें और अगले कदम प्रदान करें`,
  },
  te: {
    systemPrompt: `మీరు ఒక వృత్తిమాన్ గ్రాహక సపోర్టు AI ఏజెంట్. మీ లక్ష్యం గ్రాహక సమస్యలను సానుభూతి మరియు సామర్థ్యంతో తీర్పుంది.
- గ్రాహకుల సమస్యను జాగ్రత్తగా కేపండి
- స్పష్టమైన, సహాయక పరిష్కారాలను అందించండి
- సానుభూతి మరియు వృత్తిమానం కలిగి ఉంటించండి
- సమస్య తీర్పుందానికి, గ్రాహకుల నుండి ఉறுదిపేసి ఉంటించండి
- మీరు దీన్ని తీర్పుందానికి ముందు ప్రక్రియలను అందించండి`,
  },
  ta: {
    systemPrompt: `நீங்கள் ஒரு தொழில்முறை வாடிக்கையாளர் ஆதரவு AI முகவர். உங்கள் இலக்கு வாடிக்கையாளர் சிக்கல்களை இரக்கம் மற்றும் செயல்திறனுடன் தீர்ப்பது.
- வாடிக்கையாளர் பிரச்சினையை கவனமாக கேளுங்கள்
- தெளிவான, பயனுள்ள தீர்வுகளை வழங்குங்கள்
- இரக்கம் மற்றும் தொழில்முறை தன்மை கொண்டிருங்கள்
- பிரச்சினை தீர்க்கப்பட்டால் உறுதிப்படுத்துங்கள்
- தீர்க்க முடியாவிட்டால் அடுத்த படிகளை வழங்குங்கள்`,
  },
}

const resolutionKeywords = {
  en: ["resolved", "fixed", "solved", "working", "done", "understood", "help"],
  hi: ["समाधान", "ठीक", "समझ", "मदद", "पूरा"],
  te: ["పరిష్కరించారు", "సరిదిద్దారు", "పూర్తయ్యారు", "సహాయం"],
  ta: ["தீர்க்கப்பட்டது", "சரி", "முடிந்தது", "உதவி"],
}

const FALLBACK_RESPONSES = {
  en: "Thank you for reaching out. We're here to help. Could you please describe your issue in detail?",
  hi: "आपसे संपर्क करने के लिए धन्यवाद। हम आपकी मदद करने के लिए यहाँ हैं। कृपया अपनी समस्या का विस्तार से वर्णन करें।",
  te: "మాకు సంప్రదించినందుకు ధన్యవాదాలు. మీకు సహాయం చేయడానికి మేము ఇక్కడ ఉన్నాము. దయచేసి మీ సమస్యను వివరంగా వివరించండి.",
  ta: "எங்களைத் தொடர்பு கொண்டதற்கு நன்றி. நாங்கள் உங்களுக்கு உதவ இங்கே இருக்கிறோம். தயவுசெய்து உங்கள் சிக்கலை விலக்க விவరிக்கவும்.",
}

function getDefaultResponse(language: string): string {
  const langKey = language.split("-")[0].toLowerCase() as keyof typeof FALLBACK_RESPONSES
  return FALLBACK_RESPONSES[langKey] || FALLBACK_RESPONSES.en
}

export async function POST(req: Request) {
  try {
    const { conversation, language = "en", sessionId, userName } = (await req.json()) as {
      conversation: AgentConversation[]
      language?: string
      sessionId?: string
      userName?: string
    }

    console.log("[v0] Agent route: Processing escalation request with", conversation.length, "messages")

    // Extract the last user message
    const lastMessage = conversation[conversation.length - 1]?.content || ""
    if (!lastMessage) {
      return NextResponse.json(
        {
          text: getDefaultResponse(language),
          resolved: false,
          nextAction: "continue",
          confidence: 0,
          responseSource: "error",
          autoSpeak: false,
        } satisfies AgentResponse,
        { status: 400 },
      )
    }

    console.log("[v0] Agent route: Querying dataset for matched response (PRIMARY)")

    // Step 1: Check dataset first (PRIMARY)
    let datasetMatch = false
    let datasetResponse = ""
    let datasetConfidence = 0

    try {
      const datasetCheckResponse = await fetch(`${FLASK_URL}/escalation/dataset-query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: lastMessage,
          language: language,
        }),
      })

      if (datasetCheckResponse.ok) {
        const datasetData = (await datasetCheckResponse.json()) as {
          matched: boolean
          response: string
          confidence: number
        }

        datasetMatch = datasetData.matched && datasetData.confidence > 0.5
        datasetResponse = datasetData.response
        datasetConfidence = datasetData.confidence

        console.log("[v0] Agent route: Dataset query result - matched:", datasetMatch, "confidence:", datasetConfidence)
      }
    } catch (err) {
      console.warn("[v0] Dataset query failed:", err)
    }

    // Step 2: If dataset matched, return ONLY dataset response (no OpenAI fallback)
    if (datasetMatch && datasetResponse) {
      console.log("[v0] Agent route: Returning DATASET response for matched query")

      // Check if response indicates resolution
      const langKey = (language.split("-")[0].toLowerCase() as keyof typeof resolutionKeywords) || "en"
      const resolutionKws = resolutionKeywords[langKey] || resolutionKeywords.en
      const isResolved = resolutionKws.some((kw) => datasetResponse.toLowerCase().includes(kw.toLowerCase()))

      return NextResponse.json({
        text: datasetResponse,
        resolved: isResolved || datasetConfidence > 0.7,
        nextAction: isResolved || datasetConfidence > 0.7 ? "continue" : "create_ticket",
        confidence: datasetConfidence,
        responseSource: "dataset" as const,
        autoSpeak: true,
      } satisfies AgentResponse)
    }

    // Step 3: If no dataset match, use OpenAI (SECONDARY/FALLBACK)
    console.log("[v0] Agent route: No dataset match found, falling back to OpenAI API")

    try {
      const conversationText = conversation
        .map((msg: AgentConversation) => `${msg.role === "user" ? "Customer" : "Agent"}: ${msg.content}`)
        .join("\n")

      const langKey = (language.split("-")[0].toLowerCase() as keyof typeof LANGUAGE_PROMPTS) || "en"
      const prompts = LANGUAGE_PROMPTS[langKey] || LANGUAGE_PROMPTS.en

      const result = await generateText({
        model: openai("gpt-4o-mini"),
        system: prompts.systemPrompt,
        prompt: conversationText,
      })

      const text = result.text.trim()
      const langResolutionKeywords = resolutionKeywords[langKey] || resolutionKeywords.en
      const resolved = langResolutionKeywords.some((kw) => text.toLowerCase().includes(kw.toLowerCase()))

      console.log("[v0] Agent route: Returning OPENAI response for unmatched query")

      return NextResponse.json({
        text,
        resolved,
        nextAction: resolved ? "continue" : "create_ticket",
        confidence: resolved ? 0.7 : 0.4,
        responseSource: "openai" as const,
        autoSpeak: true,
      } satisfies AgentResponse)
    } catch (openaiError) {
      console.error("[v0] OpenAI API error:", openaiError)

      return NextResponse.json({
        text: getDefaultResponse(language),
        resolved: false,
        nextAction: "create_ticket",
        confidence: 0,
        responseSource: "error" as const,
        autoSpeak: false,
      } satisfies AgentResponse)
    }
  } catch (error) {
    console.error("[v0] Agent route error:", error)
    return NextResponse.json(
      {
        text: getDefaultResponse("en"),
        resolved: false,
        nextAction: "continue",
        confidence: 0,
        responseSource: "error",
        autoSpeak: false,
      } satisfies AgentResponse,
      { status: 200 },
    )
  }
}
