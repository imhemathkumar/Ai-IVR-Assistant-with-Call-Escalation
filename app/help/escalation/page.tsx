// Escalation system help and documentation page
"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { getSupabaseBrowserClient } from "@/lib/supabase/browser-client"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"

export default function EscalationHelpPage() {
  const router = useRouter()
  const supabase = getSupabaseBrowserClient()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let mounted = true
    supabase.auth.getUser().then(({ data }: { data: { user: any } }) => {
      if (!mounted) return
      if (!data.user) {
        router.replace("/login")
      } else {
        setReady(true)
      }
    })
    return () => {
      mounted = false
    }
  }, [router, supabase.auth])

  if (!ready) {
    return (
      <div className="container mx-auto pt-10">
        <div className="mx-auto max-w-md rounded-xl border bg-background/70 p-6 text-center">Checking session…</div>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="container mx-auto max-w-4xl px-4 py-12">
        <h1 className="text-4xl font-bold text-foreground mb-8">Escalation System Help</h1>

        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="text-2xl font-semibold text-foreground mb-4">Automatic Escalation</h2>
            <p className="text-muted-foreground mb-4">
              If the AI chatbot fails to respond to your question, it will automatically connect you to a live AI agent
              after 2 consecutive failed attempts.
            </p>
            <ul className="list-disc list-inside space-y-2 text-sm text-muted-foreground">
              <li>The system detects when responses are unavailable</li>
              <li>You'll see a message: "Connecting to live AI agent..."</li>
              <li>A live AI agent will be connected to assist you</li>
              <li>Your conversation will be recorded as a support ticket</li>
            </ul>
          </Card>

          <Card className="p-6">
            <h2 className="text-2xl font-semibold text-foreground mb-4">Manual Escalation</h2>
            <p className="text-muted-foreground mb-4">
              You can request to speak with a live agent at any time by typing one of these commands:
            </p>
            <div className="bg-muted p-4 rounded-lg mb-4 space-y-2 font-mono text-sm">
              <p>"connect to live agent"</p>
              <p>"நேரடி முகவருடன் இணைக்கவும்"</p>
              <p>"లైవ్ ఏజెంట్‌కి కనెక్ట్ చేయండి"</p>"
              <p>"लाइव एजेंट से जुड़ें"</p>
              <p>"live agent"</p>
              <p>"speak to agent"</p>
              <p>"human agent"</p>
            </div>
            <p className="text-sm text-muted-foreground">
              The system will immediately connect you to a live AI agent who can help with your issue.
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="text-2xl font-semibold text-foreground mb-4">Multi-Language Support</h2>
            <p className="text-muted-foreground mb-4">The live AI agent supports the following languages:</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🇬🇧</span>
                <span>English</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-2xl">🇮🇳</span>
                <span>Hindi (हिंदी)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-2xl">🇮🇳</span>
                <span>Telugu (తెలుగు)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-2xl">🇮🇳</span>
                <span>Tamil (தமிழ்)</span>
              </div>
            </div>
            <p className="text-sm text-muted-foreground mt-4">
              The agent will respond in the same language you're using for the chat.
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="text-2xl font-semibold text-foreground mb-4">Support Tickets</h2>
            <p className="text-muted-foreground mb-4">
              Every time you escalate to a live agent, a support ticket is automatically created. You can:
            </p>
            <ul className="list-disc list-inside space-y-2 text-sm text-muted-foreground mb-4">
              <li>View all your support tickets in one place</li>
              <li>Track the status of your issues (Open, Escalated, Resolved)</li>
              <li>See agent notes and resolution details</li>
              <li>View conversation summaries</li>
            </ul>
            <Link href="/tickets">
              <Button>View Your Tickets</Button>
            </Link>
          </Card>

          <Card className="p-6">
            <h2 className="text-2xl font-semibold text-foreground mb-4">Resolution Process</h2>
            <p className="text-muted-foreground mb-4">When you interact with a live AI agent:</p>
            <div className="space-y-3">
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center font-semibold text-sm">
                  1
                </div>
                <div>
                  <h4 className="font-medium text-foreground">Issue Creation</h4>
                  <p className="text-sm text-muted-foreground">A ticket is created with your issue details</p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center font-semibold text-sm">
                  2
                </div>
                <div>
                  <h4 className="font-medium text-foreground">Live Support</h4>
                  <p className="text-sm text-muted-foreground">Interact with the AI agent in your preferred language</p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center font-semibold text-sm">
                  3
                </div>
                <div>
                  <h4 className="font-medium text-foreground">Resolution</h4>
                  <p className="text-sm text-muted-foreground">
                    If your issue is resolved, the ticket is marked as complete. Otherwise, it remains open for
                    follow-up.
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-6 bg-blue-50 border-blue-200">
            <h2 className="text-2xl font-semibold text-blue-900 mb-4">Tips for Better Assistance</h2>
            <ul className="list-disc list-inside space-y-2 text-sm text-blue-800">
              <li>Be clear and specific about your issue</li>
              <li>Provide relevant context or error messages if applicable</li>
              <li>Be patient while the agent processes your request</li>
              <li>Confirm when your issue is resolved so the ticket can be closed</li>
              <li>Use your preferred language - our agents support multiple languages</li>
            </ul>
          </Card>
        </div>

        <div className="mt-12 flex gap-4">
          <Link href="/chat">
            <Button>Back to Chat</Button>
          </Link>
          <Link href="/tickets">
            <Button variant="outline">View Support Tickets</Button>
          </Link>
        </div>
      </div>
    </main>
  )
}
