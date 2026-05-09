"use client"
import { cn } from "@/lib/utils"

export default function ThinkingBubble({
  className,
  label = "Assistant is thinking",
}: {
  className?: string
  label?: string
}) {
  return (
    <div
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "inline-flex items-center gap-2 rounded-2xl px-4 py-2",
        // Base token-friendly styling
        "bg-muted text-foreground",
        // Glow in/out animation
        " shadow-[0_0_24px] shadow-transparent/20 animate-pulse",
        className,
      )}
    >
      <span className="sr-only">{label}</span>
      <span className="font-medium">Thinking</span>
      <span className="flex items-center gap-1">
        <span className="size-1.5 rounded-full bg-foreground/70 animate-pulse" style={{ animationDelay: "0ms" }} />
        <span className="size-1.5 rounded-full bg-foreground/70 animate-pulse" style={{ animationDelay: "200ms" }} />
        <span className="size-1.5 rounded-full bg-foreground/70 animate-pulse" style={{ animationDelay: "400ms" }} />
      </span>
    </div>
  )
}
