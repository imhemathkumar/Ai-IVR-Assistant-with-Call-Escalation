"use client"

import type { PropsWithChildren } from "react"
import Image from "next/image"

export default function AuthShell({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <div className="min-h-dvh relative overflow-hidden">
      <div className="absolute inset-0 bg-black/10" />
      <div className="relative z-10 flex items-center justify-center min-h-dvh px-4">
        <div className="w-full max-w-md rounded-xl border border-white/20 bg-white/10 backdrop-blur-lg shadow-xl p-8 text-white relative">
          <div className="w-28 h-28 -mt-20 mx-auto rounded-full bg-[#0E2A47] flex items-center justify-center shadow-lg ring-4 ring-white/20">
            <svg
              aria-hidden
              width="56"
              height="56"
              viewBox="0 0 24 24"
              className="text-white/90"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5Z" />
              <path d="M4 20a8 8 0 0 1 16 0" />
            </svg>
          </div>
          <h1 className="mt-6 text-center text-xl font-semibold tracking-wide">{title}</h1>
          <div className="mt-6 space-y-4">{children}</div>
        </div>
      </div>
    </div>
  )
}
