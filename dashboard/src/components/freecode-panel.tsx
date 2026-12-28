import { useState } from "react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { StableLabel } from "@/components/stable-label"
import { api } from "@/lib/api"
import { sessionBadge, sessionState } from "@/lib/session-status"

export type FreecodeAuthStatus = {
  valid: boolean
  email: string | null
  plan: string | null
  error: string | null
  tokenPreview: string
  models?: string[]
  defaultModel?: string
}

export function FreecodePanel({
  auth,
  authPending,
  onReload,
}: {
  auth: FreecodeAuthStatus | null
  authPending: boolean
  onReload: () => Promise<void>
}) {
  const state = sessionState(auth, authPending)
  const [token, setToken] = useState("")
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [saveError, setSaveError] = useState("")

  async function refresh() {
    if (!token.trim()) {
      setSaveError("Paste a session cookie first.")
      document.getElementById("freecodeToken")?.focus()
      return
    }
    setBusy(true)
    setSaveError("")
    try {
      const data = await api<{ email?: string | null; plan?: string | null }>("/api/admin/freecode/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ token: token.trim() }),
      })
      setToken("")
      toast.success(`freecode session saved for ${data.email || "account"} (${data.plan || "-"}).`)
      await onReload()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save the freecode session"
      setSaveError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  async function checkStatus() {
    setChecking(true)
    try {
      await onReload()
    } finally {
      setChecking(false)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>freecode.sh session</CardTitle>
          <CardDescription>
            Paste the freecode.sh session cookie, then test and save it. Use free and muse-ember for short chat, not as a Kilo Code agent. Tool calls are not supported, and prompts over 16,000 characters are truncated.
          </CardDescription>
        </div>
        <Badge variant={state === "valid" ? "default" : state === "checking" ? "secondary" : "destructive"}>
          {sessionBadge(state)}
        </Badge>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="Email" value={auth?.email || "-"} />
          <Stat label="Plan" value={auth?.plan || "-"} />
          <Stat label="Active session" value={auth?.tokenPreview || "(none)"} />
          <Stat label="Default model" value={auth?.defaultModel || "muse-ember"} />
        </div>
        <div className="grid gap-2">
          <div className="rounded-2xl border px-3 py-2">
            <div className="text-sm font-medium">DeepSeek 4.1 Flash 12-14</div>
            <code className="text-muted-foreground text-xs">free</code>
          </div>
          <div className="rounded-2xl border px-3 py-2">
            <div className="text-sm font-medium">Muse Ember 1.1</div>
            <code className="text-muted-foreground text-xs">muse-ember</code>
          </div>
        </div>
        {auth?.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {auth.error} Paste a new session cookie, then click Test and save session.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor="freecodeToken">New session token</Label>
          <Textarea
            id="freecodeToken"
            value={token}
            onChange={(e) => {
              setToken(e.target.value)
              if (saveError) setSaveError("")
            }}
            placeholder="Paste the freecode session cookie"
            aria-invalid={Boolean(saveError) || undefined}
            aria-describedby={saveError ? "freecodeToken-error" : undefined}
          />
          {saveError ? (
            <p id="freecodeToken-error" role="alert" className="text-destructive-foreground text-sm">
              {saveError}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void refresh()} disabled={busy || !token.trim()}>
            <StableLabel idle="Test and save session" busy="Saving..." pending={busy} />
          </Button>
          <Button variant="ghost" onClick={() => void checkStatus()} disabled={checking}>
            <StableLabel idle="Check status" busy="Checking..." pending={checking} />
          </Button>
        </div>
        <ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-xs leading-relaxed">
          <li>Open freecode.sh and sign in.</li>
          <li>Open DevTools, then Application, Cookies, and copy __Secure-freecode.session_token.</li>
          <li>Paste that value above and click Test and save session.</li>
        </ol>
      </CardContent>
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-black/20 px-3 py-2">
      <div className="text-muted-foreground text-xs uppercase tracking-[0.04em]">{label}</div>
      <div className="mt-1 truncate text-sm font-medium">{value}</div>
    </div>
  )
}
