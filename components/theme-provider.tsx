"use client"

import type React from "react"
import { createContext, useContext, useEffect, useMemo, useState } from "react"

type Theme = "light" | "dark" | "system"
type Ctx = {
  theme: Theme
  setTheme: (t: Theme) => void
  toggle: () => void
}

const ThemeContext = createContext<Ctx | null>(null)

function applyTheme(theme: Theme) {
  const cl = document.documentElement.classList
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches
  const effective = theme === "system" ? (prefersDark ? "dark" : "light") : theme
  cl.toggle("dark", effective === "dark")
  cl.toggle("light", effective === "light")
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window === "undefined") return "dark"
    const saved = window.localStorage.getItem("theme") as Theme | null
    return saved ?? "dark"
  })

  useEffect(() => {
    if (typeof window === "undefined") return
    applyTheme(theme)
    window.localStorage.setItem("theme", theme)
    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)")
      const onChange = () => applyTheme("system")
      mq.addEventListener("change", onChange)
      return () => mq.removeEventListener("change", onChange)
    }
  }, [theme])

  const api = useMemo<Ctx>(
    () => ({
      theme,
      setTheme: (t) => setThemeState(t),
      toggle: () => setThemeState((p) => (p === "dark" ? "light" : "dark")),
    }),
    [theme],
  )

  return <ThemeContext.Provider value={api}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider")
  return ctx
}
