"use client"

import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type ConfirmOptions = {
  title?: string
  description?: string
  okText?: string
  cancelText?: string
  danger?: boolean
}

type PromptOptions = {
  title?: string
  description?: string
  defaultValue?: string
  okText?: string
  cancelText?: string
  validate?: (value: string) => string | null | undefined
}

type DialogAPI = {
  confirm: (opts?: ConfirmOptions) => Promise<boolean>
  prompt: (opts?: PromptOptions) => Promise<string | null>
}

const AppDialogContext = React.createContext<DialogAPI | null>(null)

type InternalState =
  | { kind: "confirm"; options: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: "prompt"; options: PromptOptions; resolve: (v: string | null) => void }
  | null

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  const [state, setState] = React.useState<InternalState>(null)
  const [value, setValue] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)

  const confirm = React.useCallback((opts?: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setState({ kind: "confirm", options: opts ?? {}, resolve })
      setOpen(true)
    })
  }, [])

  const prompt = React.useCallback((opts?: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      const next = opts ?? {}
      setValue(next.defaultValue ?? "")
      setError(null)
      setState({ kind: "prompt", options: next, resolve })
      setOpen(true)
    })
  }, [])

  const api = React.useMemo<DialogAPI>(() => ({ confirm, prompt }), [confirm, prompt])

  function handleCancel() {
    if (!state) return
    if (state.kind === "confirm") state.resolve(false)
    else state.resolve(null)
    setOpen(false)
    setState(null)
    setError(null)
  }

  function handleOK() {
    if (!state) return
    if (state.kind === "confirm") {
      state.resolve(true)
      setOpen(false)
      setState(null)
      return
    }
    const v = value
    const maybeErr = state.options.validate?.(v)
    if (maybeErr) {
      setError(maybeErr)
      return
    }
    state.resolve(v)
    setOpen(false)
    setState(null)
  }

  function handleOpenChange(next: boolean) {
    if (!next) handleCancel()
  }

  const host = typeof window !== "undefined" ? window.location.host : "This site"
  const okText = state?.kind === "confirm" ? (state.options.okText ?? "OK") : (state?.options.okText ?? "OK")
  const cancelText =
    state?.kind === "confirm" ? (state.options.cancelText ?? "Cancel") : (state?.options.cancelText ?? "Cancel")

  const okClass = cn(
    "rounded-full px-5",
    state?.kind === "confirm" && state.options.danger
      ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
      : "",
  )
  const cancelClass = "rounded-full px-5"

  return (
    <AppDialogContext.Provider value={api}>
      {children}
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-pretty">{host} says</DialogTitle>
            {state?.kind === "confirm" ? (
              state.options.description ? (
                <DialogDescription>{state.options.description}</DialogDescription>
              ) : null
            ) : state?.options.description ? (
              <DialogDescription>{state.options.description}</DialogDescription>
            ) : null}
          </DialogHeader>

          {state?.kind === "prompt" ? (
            <div className="grid gap-2">
              <Input
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    handleOK()
                  }
                }}
                aria-invalid={!!error}
              />
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>
          ) : null}

          <DialogFooter className="gap-2">
            <Button type="button" variant="default" className={okClass} onClick={handleOK}>
              {okText}
            </Button>
            <Button type="button" variant="ghost" className={cancelClass} onClick={handleCancel}>
              {cancelText}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppDialogContext.Provider>
  )
}

export function useAppDialog() {
  const ctx = React.useContext(AppDialogContext)
  if (!ctx) throw new Error("useAppDialog must be used within <DialogProvider>")
  return ctx
}
