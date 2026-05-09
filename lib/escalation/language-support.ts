// Multi-language support utilities for the escalation system

export type SupportedLanguage = "en" | "hi" | "te" | "ta"

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: "English",
  hi: "हिंदी",
  te: "తెలుగు",
  ta: "தமிழ்",
}

export const ESCALATION_MESSAGES: Record<SupportedLanguage, Record<string, string>> = {
  en: {
    manualEscalationStart: "Connecting to live AI agent...",
    autoEscalationStart: "I apologize, but I'm having difficulty responding. Connecting you to a live AI agent...",
    agentConnected: "Thank you for contacting our live support. I'm here to help resolve your issue.",
    agentClosing: "Thank you for using our support. Have a great day!",
    ticketCreated: "Support ticket #{{ticketId}} has been created for your records.",
    ticketResolved: "Your issue has been marked as resolved. Thank you for your patience!",
    ticketPending: "Your issue is still pending. A support agent will follow up with you soon.",
  },
  hi: {
    manualEscalationStart: "लाइव एआई एजेंट से जुड़ रहे हैं...",
    autoEscalationStart: "मुझे खेद है, लेकिन मुझे प्रतिक्रिया देने में कठिनाई हो रही है। आपको एक लाइव एआई एजेंट से जोड़ रहे हैं...",
    agentConnected: "हमारे लाइव सपोर्ट से संपर्क करने के लिए धन्यवाद। आपकी समस्या को हल करने में मैं यहाँ हूँ।",
    agentClosing: "हमारी सपोर्ट का उपयोग करने के लिए धन्यवाद। आपका दिन शुभ हो!",
    ticketCreated: "समर्थन टिकट #{{ticketId}} आपके रिकॉर्ड के लिए बनाया गया है।",
    ticketResolved: "आपकी समस्या को समाधान के रूप में चिह्नित किया गया है। आपके धैर्य के लिए धन्यवाद!",
    ticketPending: "आपकी समस्या अभी लंबित है। एक समर्थन एजेंट जल्द ही आपके साथ संपर्क करेगा।",
  },
  te: {
    manualEscalationStart: "లైవ్ AI ఏజెంట్‌కు కనెక్ట్ చేస్తున్నాను...",
    autoEscalationStart:
      "నన్ను క్షమించండి, కానీ నేను ప్రతిస్పందించడంలో ఇబ్బందులను ఎదుర్కొంటున్నాను. మిమ్మల్ని లైవ్ AI ఏజెంట్‌కు కనెక్ట్ చేస్తున్నాను...",
    agentConnected: "మా లైవ్ సపోర్టుకు సంపర్కం చేసినందుకు ధన్యవాదాలు. మీ సమస్యను పరిష్కరించడానికి నేను ఇక్కడ ఉన్నాను.",
    agentClosing: "మా సపోర్టు ఉపయోగించినందుకు ధన్యవాదాలు. మీకు గ్రేట్ డే ఉండాలని కోరుకుంటున్నాను!",
    ticketCreated: "సపోర్ట్ టిక్కెట్ #{{ticketId}} మీ రికార్డ్‌ల కోసం సృష్టించబడింది.",
    ticketResolved: "మీ సమస్య పరిష్కరించబడినట్లు గుర్తించబడింది. మీ ఓర్పుకు ధన్యవాదాలు!",
    ticketPending: "మీ సమస్య ఇప్పుడు ��ెండింగ్‌లో ఉంది. సపోర్ట్ ఏజెంట్ త్వర���ో మీతో సంపర్కం చేస్తారు.",
  },
  ta: {
    manualEscalationStart: "நேரடி AI முகவருடன் இணைக்கிறது...",
    autoEscalationStart:
      "மன்னிக்கவும், பதிலளிப்பதில் எனக்கு சிக்கல் உள்ளது. நேரடி AI முகவருடன் உங்களை இணைக்கிறேன்...",
    agentConnected: "எங்கள்ライవ் சப్போர్டுக்கு தொடர்பு கொண்டதற்கு நன்றி. உங்கள் சிக்ளையை தீர்க்க நான் இங்கு இருக்கிறேன்.",
    agentClosing: "எங்கள் சப்போர்ட்டைப் பயன்படுத்தியதற்கு நன்றி. நீங்களும் நல்ல நாளை மனைவியுங்கள்!",
    ticketCreated: "சப்போர்ట் டிக்கெட் #{{ticketId}} உங்கள் பதிவுக்கு உருவாக்கப்பட்டுள்ளது.",
    ticketResolved: "உங்கள் சிக்ளை தீர்க்கப்பட்ட என குறிக்கப்பட்டுள்ளது. உங்கள் பொறுமைக்கு நன்றி!",
    ticketPending: "உங்கள் சிக்ளை இன்னும் நிலுவையில் உள்ளது. சப்போர்ட் ఏजెంट் விரைவில் உங்களுடன் தொடர்பு கொள்வார்.",
  },
}

export function getLanguageCode(locale: string): SupportedLanguage {
  const code = locale.split("-")[0].toLowerCase()
  if (code === "hi") return "hi"
  if (code === "te") return "te"
  if (code === "ta") return "ta"
  return "en"
}

export function getEscalationMessage(
  language: string,
  key: keyof typeof ESCALATION_MESSAGES.en,
  variables?: Record<string, string>,
): string {
  const langCode = getLanguageCode(language)
  let message = ESCALATION_MESSAGES[langCode][key] || ESCALATION_MESSAGES.en[key]

  if (variables) {
    Object.entries(variables).forEach(([k, v]) => {
      message = message.replace(`{{${k}}}`, v)
    })
  }

  return message
}

// Get voice language code for Web Speech API
export function getVoiceLanguageCode(language: string): string {
  const code = language.toLowerCase()
  if (code.includes("hi")) return "hi-IN"
  if (code.includes("te")) return "te-IN"
  if (code.includes("ta")) return "ta-IN"
  return "en-US"
}
