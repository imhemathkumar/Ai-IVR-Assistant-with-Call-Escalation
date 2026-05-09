import type React from "react"
import type { Metadata } from "next"
import { Inter, JetBrains_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
// @ts-ignore: CSS module import without type declarations
import "./globals.css"
import AppHeader from "@/components/app-header"
import { Suspense } from "react"
import AnimatedBackground from "@/components/animated-background"
import { ThemeProvider } from "@/components/theme-provider"
import { DialogProvider } from "@/components/ui/app-dialog"

const fontSans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
})

const fontMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: "Chatbot",
  description: "An AI-powered chatbot built with Next.js, Supabase.",
  generator: "Next.js",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`font-sans ${fontSans.variable} ${fontMono.variable} antialiased`}>
        <ThemeProvider>
          <DialogProvider>
            <AnimatedBackground />

            <Suspense fallback={<div>Loading...</div>}>
              <AppHeader />
              <div className="pt-16">{children}</div>
              <Analytics />
            </Suspense>
          </DialogProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
