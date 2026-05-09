"use client"

import { useTheme } from "@/components/theme-provider"

export default function SettingsPage() {
  const { theme, setTheme } = useTheme()

  return (
    <main className="container mx-auto px-4 py-10">
      <section className="mx-auto max-w-2xl rounded-2xl glass-card p-6 shadow-lg">
        <h1 className="text-2xl font-semibold text-pretty">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Personalize your experience.</p>

        <div className="mt-6 grid gap-5">
          <div className="rounded-xl border bg-background/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">Theme</div>
                <div className="text-xs text-muted-foreground">Choose your appearance</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className={`btn-secondary ${theme === "light" ? "ring-2 ring-primary" : ""}`}
                  onClick={() => setTheme("light")}
                >
                  Light
                </button>
                <button
                  className={`btn-secondary ${theme === "dark" ? "ring-2 ring-primary" : ""}`}
                  onClick={() => setTheme("dark")}
                >
                  Dark
                </button>
                <button
                  className={`btn-secondary ${theme === "system" ? "ring-2 ring-primary" : ""}`}
                  onClick={() => setTheme("system")}
                >
                  System
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-background/60 p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">Preferred language</div>
                <div className="text-xs text-muted-foreground">Used as default in chat</div>
              </div>
              <select className="border rounded-md px-2 py-1 bg-background">
                <option>English (US)</option>
                <option>Español (ES)</option>
                <option>Français (FR)</option>
                <option>Deutsch (DE)</option>
                <option>हिन्दी (IN)</option>
              </select>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
