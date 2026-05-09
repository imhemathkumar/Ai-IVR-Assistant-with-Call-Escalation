"use client"

const LANGS = [
  { code: "en-US", label: "English" },
  { code: "hi-IN", label: "Hindi" },
  { code: "te-IN", label: "Telugu" },
  { code: "ta-IN", label: "Tamil" },
]

export function LanguageSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (code: string) => void
}) {
  return (
    <select
      aria-label="Language"
      className="rounded-md bg-(--card) text-(--muted-foreground) border border-(--border) px-2 py-1"
      value={value}
      onChange={(e) => {
        const code = e.target.value
        onChange(code)
        try {
          localStorage.setItem("voicechat:lang:global", code)
          window.dispatchEvent(new CustomEvent("voicechat:lang-changed", { detail: { code } }))
        } catch {}
      }}
    >
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>
          {l.label}
        </option>
      ))}
    </select>
  )
}
