export default function Home() {
  return (
    <main className="container mx-auto px-4 py-12">
      <section className="mx-auto max-w-3xl rounded-2xl glass-card p-8 shadow-lg animate-in fade-in slide-in-from-bottom-4">
        <h1 className="text-balance text-4xl font-semibold tracking-tight">AI Voice Customer Support</h1>
        <p className="mt-3 text-pretty text-muted-foreground">
          Multilingual, voice-enabled assistant trained on your dataset. Sign in to start chatting.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a className="btn-secondary" href="/login">
            Log in
          </a>
          <a className="btn-secondary" href="/signup">
            Sign up
          </a>
        </div>
        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border bg-background/60 p-4">
            <div className="text-sm font-medium">Voice</div>
            <div className="text-xs text-muted-foreground">Speak or type messages</div>
          </div>
          <div className="rounded-xl border bg-background/60 p-4">
            <div className="text-sm font-medium">Multilingual</div>
            <div className="text-xs text-muted-foreground">English, Español, Français and more</div>
          </div>
          <div className="rounded-xl border bg-background/60 p-4">
            <div className="text-sm font-medium">Sessions</div>
            <div className="text-xs text-muted-foreground">Switch between saved chats</div>
          </div>
        </div>
      </section>
    </main>
  )
}
