import { useState } from "react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { StableLabel } from "@/components/stable-label"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { api, type AuthStatus } from "@/lib/api"
import { sessionBadge, sessionState } from "@/lib/session-status"

export function AuthPanel({
  auth,
  authPending,
  onReload,
}: {
  auth: AuthStatus | null
  authPending: boolean
  onReload: () => Promise<void>
}) {
  const state = sessionState(auth, authPending)
  const [token, setToken] = useState("")
  const [cf, setCf] = useState("")
  const [ua, setUa] = useState("")
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [saveError, setSaveError] = useState("")

  async function refresh() {
    if (!token.trim()) {
      setSaveError("Paste a session token first.")
      document.getElementById("newToken")?.focus()
      return
    }
    setBusy(true)
    setSaveError("")
    try {
      const body: Record<string, string> = { token: token.trim() }
      if (cf.trim()) body.cfClearance = cf.trim()
      if (ua.trim()) body.userAgent = ua.trim()
      const data = await api<{ email?: string | null; plan?: string | null }>("/api/admin/auth/refresh", {
        method: "POST",
        body: JSON.stringify(body),
      })
      setToken("")
      setCf("")
      setUa("")
      toast.success(`Token saved and valid for ${data.email || "account"} (${data.plan || "-"}).`)
      await onReload()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save the token"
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

  async function clearCf() {
    setClearing(true)
    try {
      await api("/api/admin/auth/clear-cf", { method: "POST", body: "{}" })
      setClearOpen(false)
      toast.success("Cloudflare cookie and User-Agent cleared.")
      await onReload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to clear the Cloudflare cookie")
    } finally {
      setClearing(false)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Openference session</CardTitle>
          <CardDescription>Paste the Openference session token, then test and save it.</CardDescription>
        </div>
        <Badge variant={state === "valid" ? "default" : state === "checking" ? "secondary" : "destructive"}>
          {sessionBadge(state)}
        </Badge>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="Email" value={auth?.email || "-"} />
          <Stat label="Plan / status" value={auth?.plan || "-"} />
          <Stat label="Active token" value={auth?.tokenPreview || "(none)"} />
          <Stat label="Cloudflare cookie" value={auth?.cfClearanceConfigured ? "Set" : "Not set"} />
        </div>
        {auth?.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {auth.error} Paste a new session token, then click Test and save token.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor="newToken">New session token</Label>
          <Textarea
            id="newToken"
            value={token}
            onChange={(e) => {
              setToken(e.target.value)
              if (saveError) setSaveError("")
            }}
            placeholder="session_..."
            aria-invalid={Boolean(saveError) || undefined}
            aria-describedby={saveError ? "newToken-error" : undefined}
          />
          {saveError ? (
            <p id="newToken-error" role="alert" className="text-destructive-foreground text-sm">
              {saveError}
            </p>
          ) : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="newCf">Cloudflare clearance cookie (optional)</Label>
          <Textarea id="newCf" value={cf} onChange={(e) => setCf(e.target.value)} placeholder="Leave empty if not needed" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="newUa">User-Agent (optional)</Label>
          <Input id="newUa" value={ua} onChange={(e) => setUa(e.target.value)} placeholder="Leave empty for the default" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void refresh()} disabled={busy || !token.trim()}>
            <StableLabel idle="Test and save token" busy="Saving..." pending={busy} />
          </Button>
          <Button variant="outline" onClick={() => setClearOpen(true)}>
            Clear Cloudflare cookie
          </Button>
          <Button variant="ghost" onClick={() => void checkStatus()} disabled={checking}>
            <StableLabel idle="Check status" busy="Checking..." pending={checking} />
          </Button>
        </div>
        <ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-xs leading-relaxed">
          <li>Open chat.openference.com and sign in.</li>
          <li>Open DevTools, then Application, Local Storage, and copy accessToken from deyin.tokens.</li>
          <li>Paste that value above and click Test and save token.</li>
          <li>If Cloudflare blocks the request, also paste the cf_clearance cookie and User-Agent from that same request.</li>
        </ol>
      </CardContent>
      <ConfirmDialog
        open={clearOpen}
        title="Clear Cloudflare cookie?"
        description="Openference requests may start failing Cloudflare checks until you paste a new cookie."
        confirmLabel="Clear cookie"
        confirmVariant="destructive"
        busy={clearing}
        onCancel={() => setClearOpen(false)}
        onConfirm={() => void clearCf()}
      />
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
