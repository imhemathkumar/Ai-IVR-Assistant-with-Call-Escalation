# AI Voice Chatbot - Escalation System Documentation

## Overview

The escalation system provides automatic and manual escalation to live AI agents when the chatbot cannot respond to user queries. It features multi-language support (English, Hindi, Telugu, Tamil), automatic support ticket generation, and resolution tracking.

## Architecture

### Components

1. **EscalationService** (`lib/escalation/escalation-service.ts`)
   - Manages support ticket lifecycle
   - Stores tickets in browser localStorage
   - Handles ticket creation, resolution, and reopening

2. **Gemini AI Agent** (`lib/escalation/gemini-agent.ts`)
   - Uses Google Gemini 2.0 Flash model via Vercel AI Gateway
   - Provides language-aware responses
   - Detects issue resolution

3. **Live Agent Modal** (`components/chat/live-agent-modal.tsx`)
   - Professional UI for live agent interactions
   - Real-time conversation display
   - Resolution tracking

4. **Language Support** (`lib/escalation/language-support.ts`)
   - Multi-language escalation messages
   - Language code handling
   - Locale-to-language mapping

5. **Support Tickets Dashboard** (`components/chat/support-tickets-dashboard.tsx`)
   - View all support tickets
   - Filter by status (open, escalated, resolved)
   - Track issue details and resolutions

## How It Works

### Automatic Escalation

1. User sends a message to the chatbot
2. If the server fails to respond (network error, timeout, etc.), failure count increments
3. After 2 consecutive failures, system automatically escalates to live agent
4. User sees: "Connecting to live AI agent..."
5. Live agent modal opens with conversation history
6. Support ticket is automatically created

### Manual Escalation

Users can type any of these commands to request immediate escalation:
- "connect to live agent"
- "live agent"
- "speak to agent"
- "human agent"

The system detects these commands and immediately opens the live agent modal.

### Support Ticket Flow

\`\`\`
User Issue
    ↓
Automatic/Manual Escalation
    ↓
Support Ticket Created (status: escalated)
    ↓
Live Agent Interaction
    ↓
Issue Resolved? → Yes → Ticket Marked as Resolved
    ↓ No
    ↓
Ticket Remains Open → Follow-up Support
\`\`\`

## Multi-Language Support

The system supports:
- **English** (en-US)
- **Hindi** (hi-IN, हिंदी)
- **Telugu** (te-IN, తెలుగు)
- **Tamil** (ta-IN, தமிழ்)

Each language has:
- System prompts for the AI agent
- Escalation messages
- Resolution keywords
- Confirmation phrases

## API Endpoints

### Create Ticket
\`\`\`
POST /api/escalation/create-ticket
Content-Type: application/json

{
  "ticketId": "uuid",
  "sessionId": "session-id",
  "issue": "User's issue description",
  "language": "en-US",
  "conversationSummary": "Summary of previous messages",
  "isManualEscalation": true/false
}

Response:
{
  "success": true,
  "ticketId": "uuid",
  "message": "Support ticket created successfully"
}
\`\`\`

### Resolve Ticket
\`\`\`
POST /api/escalation/resolve-ticket
Content-Type: application/json

{
  "ticketId": "uuid",
  "resolution": "How the issue was resolved",
  "agentNotes": "Additional notes from agent"
}

Response:
{
  "success": true,
  "ticketId": "uuid",
  "message": "Support ticket marked as resolved"
}
\`\`\`

### Get User Tickets
\`\`\`
GET /api/escalation/get-tickets

Response:
{
  "success": true,
  "tickets": [
    {
      "id": "uuid",
      "sessionId": "session-id",
      "status": "resolved|open|escalated",
      "issue": "Issue description",
      "language": "en-US",
      "createdAt": 1234567890,
      "updatedAt": 1234567890,
      "resolution": "Resolution text",
      "agentNotes": "Notes"
    }
  ]
}
\`\`\`

## Client-Side Features

### Voice Chat Integration
- Automatic failure detection
- Manual escalation command recognition
- Language preservation during escalation
- Conversation history passing

### Live Agent Modal
- Real-time chat interface
- Language-aware messages
- Resolution confirmation
- Ticket status display

### Support Tickets Dashboard
- Filter tickets by status
- View issue summaries
- See agent notes and resolutions
- Track timestamps

## Configuration

### Environment Variables

No additional environment variables required. The system uses:
- Existing Supabase auth
- Vercel AI Gateway (Gemini model)
- Browser localStorage for tickets

### Server-Side (server.py)

The Flask server automatically:
- Detects user language from text
- Returns appropriate TTS locale codes
- Handles multi-language responses
- Translates messages when needed

## Error Handling

### Failed TTS
- Falls back to browser speech synthesis
- Logs errors without interrupting flow

### Failed Escalation
- Displays user-friendly error message
- Allows retry or continues with chat

### Missing User
- Redirects to login
- Preserves session data

## Storage

### Client-Side (localStorage)
- Support tickets JSON
- Session language preferences
- Speaker on/off state

### Server-Side (Future Enhancement)
- Supabase database for persistent tickets
- User ticket associations
- Ticket analytics and reporting

## Security Considerations

1. **Authentication**: All API endpoints require valid Supabase auth
2. **Data Privacy**: Tickets stored client-side by default; can be migrated to database
3. **Language Safety**: Multi-language prompts reviewed for cultural appropriateness
4. **Rate Limiting**: Implement rate limits on API endpoints (future enhancement)

## Monitoring & Analytics

### Tracking Points
- Escalation type (automatic vs manual)
- Resolution rate
- Average response time
- Language distribution
- Issue categories

### Future Enhancements
- Escalation metrics dashboard
- Agent performance tracking
- Customer satisfaction surveys
- Issue categorization and trending

## Testing

### Manual Testing Checklist
- [ ] Manual escalation with each language
- [ ] Automatic escalation after 2 failures
- [ ] Ticket creation and viewing
- [ ] Resolution marking
- [ ] Language switching during chat
- [ ] TTS in all supported languages
- [ ] Modal UI responsiveness
- [ ] Conversation history preservation

### Integration Points to Test
- Voice chat → escalation trigger
- Escalation → Gemini AI agent
- Agent response → TTS output
- Ticket creation → dashboard view
- Session persistence → locale preservation

## Future Enhancements

1. **Database Integration**
   - Persist tickets to Supabase
   - Query historical tickets
   - Generate reports

2. **Human Agent Integration**
   - Real human agent handoff
   - Chat queue management
   - Agent availability status

3. **Advanced Analytics**
   - Issue categorization
   - Sentiment analysis
   - Resolution time tracking
   - Customer satisfaction scores

4. **AI Improvements**
   - Fine-tuned models per language
   - Context memory across sessions
   - Proactive issue detection

5. **Notification System**
   - Email ticket updates
   - Push notifications
   - SMS alerts for urgent issues

## Support & Troubleshooting

### Common Issues

**Problem**: Escalation button not showing
- **Solution**: Ensure localStorage is enabled in browser

**Problem**: Gemini API errors
- **Solution**: Check Vercel AI Gateway configuration and model availability

**Problem**: Language not detected correctly
- **Solution**: Ensure Flask server is running with proper language detection

**Problem**: TTS audio not playing
- **Solution**: Check speaker settings, browser permissions, and audio context state

## Resources

- [Gemini AI Documentation](https://ai.google.dev/docs)
- [Vercel AI Gateway](https://vercel.com/docs/ai)
- [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)
- [Supabase Documentation](https://supabase.com/docs)
