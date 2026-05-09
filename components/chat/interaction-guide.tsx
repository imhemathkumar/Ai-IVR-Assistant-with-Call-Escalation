"use client"

import { useState, useEffect } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

interface InteractionStep {
  step: number
  title: string
  description: string
  expectedInput: string
  completed: boolean
}

interface InteractionGuideProps {
  flowType?: string
  onSuggestedInput?: (input: string) => void
}

export default function InteractionGuide({ flowType, onSuggestedInput }: InteractionGuideProps) {
  const [steps, setSteps] = useState<InteractionStep[]>([])
  const [currentStep, setCurrentStep] = useState(0)

  // Map flow types to their interaction patterns
  const flowGuides: Record<string, InteractionStep[]> = {
    order_inquiry: [
      {
        step: 1,
        title: "Provide Order Number",
        description: "Share your order number so we can look up the details.",
        expectedInput: "Order #123456 or just the number",
        completed: false,
      },
      {
        step: 2,
        title: "Review Order Status",
        description: "We'll check your order status and estimated delivery date.",
        expectedInput: "Automatic",
        completed: false,
      },
      {
        step: 3,
        title: "Additional Help",
        description: "Is there anything else you'd like to know about your order?",
        expectedInput: "Yes/No or your question",
        completed: false,
      },
    ],
    order_cancellation: [
      {
        step: 1,
        title: "Confirm Order Number",
        description: "Please provide the order number you want to cancel.",
        expectedInput: "Order #123456",
        completed: false,
      },
      {
        step: 2,
        title: "Verify Cancellation",
        description: "We'll confirm the order details and request cancellation authorization.",
        expectedInput: "Confirm or decline",
        completed: false,
      },
      {
        step: 3,
        title: "Processing",
        description: "Your cancellation request is being processed. You'll receive a confirmation email.",
        expectedInput: "Automatic",
        completed: false,
      },
    ],
    billing_issue: [
      {
        step: 1,
        title: "Verify Identity",
        description: "We need your email or phone number to find your account.",
        expectedInput: "Email or phone number",
        completed: false,
      },
      {
        step: 2,
        title: "Describe Issue",
        description: "Please describe the billing problem you're experiencing.",
        expectedInput: "Details about the issue",
        completed: false,
      },
      {
        step: 3,
        title: "Escalation",
        description: "We'll escalate your case to our billing team for resolution.",
        expectedInput: "Automatic",
        completed: false,
      },
    ],
  }

  useEffect(() => {
    if (flowType && flowGuides[flowType]) {
      setSteps(flowGuides[flowType])
      setCurrentStep(0)
    }
  }, [flowType])

  if (!flowType || !steps.length) {
    return null
  }

  return (
    <Card className="mx-4 mb-3 p-3 bg-muted/30 border-muted">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <h3 className="text-xs font-semibold text-foreground mb-2">Guided Conversation Flow</h3>

          {/* Progress indicator */}
          <div className="flex gap-1 mb-3">
            {steps.map((s) => (
              <div
                key={s.step}
                className={`flex-1 h-1 rounded-full transition-colors ${
                  currentStep >= s.step ? "bg-primary" : "bg-muted"
                }`}
              />
            ))}
          </div>

          {/* Current step */}
          {steps[currentStep] && (
            <div className="space-y-2">
              <div>
                <p className="text-xs font-medium text-primary">
                  Step {steps[currentStep].step} of {steps.length}
                </p>
                <p className="text-sm font-semibold text-foreground">{steps[currentStep].title}</p>
                <p className="text-xs text-muted-foreground">{steps[currentStep].description}</p>
              </div>

              {/* Suggested input box */}
              <div className="bg-background/50 rounded p-2 border border-muted">
                <p className="text-xs font-medium text-muted-foreground mb-1">Expected Input:</p>
                <p className="text-xs text-foreground italic">{steps[currentStep].expectedInput}</p>
              </div>

              {/* Quick action buttons */}
              {currentStep < steps.length - 1 && (
                <div className="flex gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="text-xs"
                    onClick={() => {
                      setCurrentStep(Math.min(currentStep + 1, steps.length - 1))
                    }}
                  >
                    Next Step
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mini steps sidebar */}
        <div className="flex flex-col gap-1">
          {steps.map((s) => (
            <button
              key={s.step}
              onClick={() => setCurrentStep(s.step - 1)}
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${
                currentStep === s.step - 1
                  ? "bg-primary text-primary-foreground"
                  : currentStep > s.step - 1
                    ? "bg-primary/50 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
              }`}
              title={s.title}
            >
              {s.step}
            </button>
          ))}
        </div>
      </div>
    </Card>
  )
}
