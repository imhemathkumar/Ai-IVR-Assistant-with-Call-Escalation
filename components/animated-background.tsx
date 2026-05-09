"use client"

export default function AnimatedBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      <div className="holo-bg absolute inset-0" />
      <div className="noise-overlay absolute inset-0 mix-blend-soft-light opacity-35" />
    </div>
  )
}
