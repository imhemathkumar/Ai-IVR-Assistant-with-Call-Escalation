import { NextResponse } from "next/server"
import { openai } from "@ai-sdk/openai"
import { generateText } from "ai"

export type AgentConversation = {
  role: "user" | "assistant"
  content: string
  language: string
}

export type AgentResponse = {
  text: string
  resolved: boolean
  nextAction?: "continue" | "create_ticket" | "end_session"
  confidence: number
}

const LANGUAGE_PROMPTS = {
  en: {
    systemPrompt: `You are a professional customer support AI agent. Your goal is to resolve customer issues with empathy and efficiency. 
- Listen carefully to the customer's problem
- Provide clear, helpful solutions
- Be empathetic and professional
- If the issue is resolved, confirm with the customer
- If you cannot resolve it, acknowledge and provide next steps`,
    acknowledgement: "Thank you for reaching out. I understand your concern. Let me help you with that.",
  },
  hi: {
    systemPrompt: `आप एक पेशेवर ग्राहक सहायता एआई एजेंट हैं। आपका लक्ष्य ग्राहक समस्याओं को सहानुभूति और दक्षता के साथ हल करना है।
- ग्राहक की समस्या को ध्यान से सुनें
- स्पष्ट, सहायक समाधान प्रदान करें
- सहानुभूतिपूर्ण और पेशेवर रहें
- यदि समस्या हल हो गई है, तो ग्राहक से पुष्टि करें
- यदि आप इसे हल नहीं कर सकते, तो स्वीकार करें और अगले कदम प्रदान करें`,
    acknowledgement: "आपके संपर्क के लिए धन्यवाद। मैं आपकी चिंता को समझता हूं। मुझे आपकी मदद करने दें।",
  },
  te: {
    systemPrompt: `మీరు ఒక వృత్తిమాన్ గ్రాహక సపోర్టు AI ఏజెంట్. మీ లక్ష్యం గ్రాహక సమస్యలను సానుభూతి మరియు సామర్థ్యంతో పరిష్కరించడం.
- గ్రాహకుల సమస్యను జాగ్రత్తగా విను
- స్పష్టమైన, సహాయక పరిష్కారాలను అందించండి
- సానుభూతి మరియు వృత్తిమానం కలిగి ఉండండి
- సమస్య పరిష్కరించబడితే, గ్రాహకుల నుండి నిర్ధారణ పొందండి
- మీరు దీన్ని పరిష్కరించలేకపోతే, ఒప్పుకోండి మరియు తదుపరి దశలను ఇవ్వండి`,
    acknowledgement: "సంపర్కం కోసం ధన్యవాదాలు. నేను మీ ఆందోళనను అర్థం చేసుకున్నాను. మీకు సహాయం చేస్తాను.",
  },
  ta: {
    systemPrompt: `நீங்கள் ஒரு தொழில்முறை வாடிக்கையாளர் ஆதரவு AI முகவர். உங்கள் இலக்கு வாடிக்கையாளர் சிக்கல்களை இரக்கம் மற்றும் செயல்திறனுடன் தீர்ப்பது.
- வாடிக்கையாளர் பிரச்சினையை கவனமாக கேளுங்கள்
- தெளிவான, பயனுள்ள தீர்வுகளை வழங்குங்கள்
- இரக்கம் மற்றும் தொழில்முறை தன்மை கொண்டிருங்கள்
- பிரச்சினை தீர்க்கப்பட்டால் உறுதிப்படுத்துங்கள்
- தீர்க்க முடியாவிட்டால் அடுத்த படிகளை வழங்குங்கள்`,
    acknowledgement: "தொடர்புக்கு நன்றி. உங்கள் கவலையை புரிந்துகொண்டேன். உதவுகிறேன்.",
  },
}

// ----------------------------
//   MAIN API ROUTE HANDLER
// ----------------------------
export async function POST(req: Request) {
  try {
    const { conversation, language = "en" } = await req.json()

    const langKey = (language.split("-")[0].toLowerCase() as keyof typeof LANGUAGE_PROMPTS) || "en"
    const prompts = LANGUAGE_PROMPTS[langKey] || LANGUAGE_PROMPTS.en

    const conversationText = conversation
      .map((msg: AgentConversation) => `${msg.role === "user" ? "Customer" : "Agent"}: ${msg.content}`)
      .join("\n")

    const result = await generateText({
      model: openai("gpt-4o-mini"),
      system: prompts.systemPrompt,
      prompt: conversationText,
    })

    const text = result.text.trim()

    const resolutionKeywords = {
      en: ["resolved", "fixed", "solved", "working", "done", "understood", "help"],
      hi: ["समाधान", "ठीक", "समझ", "मदद", "पूरा"],
      te: ["పరిష్కరించారు", "సరిదిద్దారు", "పూర్తయ్యారు", "సహాయం"],
      ta: ["தீர்க்கப்பட்டது", "சரி", "முடிந்தது", "உதவி"],
    }

    const resolved = resolutionKeywords[langKey].some((kw) => text.toLowerCase().includes(kw.toLowerCase()))

    const response: AgentResponse = {
      text,
      resolved,
      nextAction: "continue",
      confidence: resolved ? 0.8 : 0.5,
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("[v0] OpenAI agent error:", error)
    return NextResponse.json(
      {
        text: "I'm sorry, I couldn't process that. A support ticket will be created.",
        resolved: false,
        nextAction: "create_ticket",
        confidence: 0.2,
      },
      { status: 500 },
    )
  }
}
