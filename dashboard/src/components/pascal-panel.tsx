import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { StableLabel } from "@/components/stable-label"
import { api } from "@/lib/api"
import { sessionBadge, sessionState } from "@/lib/session-status"

export type PascalAuthStatus = {
  valid: boolean
  email: string | null
  plan: string | null
  error: string | null
  tokenPreview: string
  projectId?: string | null
  defaultModel?: string
  effort?: string
}

export function PascalPanel({
  auth,
  authPending,
  onReload,
}: {
  auth: PascalAuthStatus | null
  authPending: boolean
  onReload: () => Promise<void>
}) {
  const state = sessionState(auth, authPending)
  const [cookie, setCookie] = useState("")
  const [projectId, setProjectId] = useState(auth?.projectId || "")
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [saveError, setSaveError] = useState("")

  useEffect(() => {
    if (auth?.projectId && !projectId) setProjectId(auth.projectId)
  }, [auth?.projectId, projectId])

  async function refresh() {
    if (!cookie.trim()) {
      setSaveError("Paste a session cookie first.")
      document.getElementById("pascalCookie")?.focus()
      return
    }
    if (!projectId.trim()) {
      setSaveError("Enter the Pascal project ID.")
      document.getElementById("pascalProjectId")?.focus()
      return
    }
    setBusy(true)
    setSaveError("")
    try {
      const data = await api<{ email?: string | null; plan?: string | null }>("/api/admin/pascal/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ cookie: cookie.trim(), projectId: projectId.trim() }),
      })
      setCookie("")
      toast.success(`Pascal session saved for ${data.email || "account"} (${data.plan || "-"}).`)
      await onReload()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save the Pascal session"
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
          <CardTitle>Pascal session</CardTitle>
          <CardDescription>
            Paste the editor.pascal.app cookie header and project ID. Clients call this source as kimi-k3-1-pro with effort low. WRouter keeps its own Pascal thread and does not forward client tools.
          </CardDescription>
        </div>
        <Badge variant={state === "valid" ? "default" : state === "checking" ? "secondary" : "destructive"}>
          {sessionBadge(state)}
        </Badge>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="Email" value={auth?.email || "-"} />
          <Stat label="Role" value={auth?.plan || "-"} />
          <Stat label="Active session" value={auth?.tokenPreview || "(none)"} />
          <Stat label="Project ID" value={auth?.projectId || "-"} />
          <Stat label="Default model" value={auth?.defaultModel || "kimi-k3-1-pro"} />
          <Stat label="Reasoning effort" value={auth?.effort || "low"} />
        </div>
        {auth?.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {auth.error} Paste a new session cookie and project ID, then click Test and save session.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor="pascalProjectId">Project ID</Label>
          <Input
            id="pascalProjectId"
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value)
              if (saveError) setSaveError("")
            }}
            placeholder="project_..."
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="pascalCookie">New session cookie</Label>
          <Textarea
            id="pascalCookie"
            value={cookie}
            onChange={(e) => {
              setCookie(e.target.value)
              if (saveError) setSaveError("")
            }}
            placeholder="Paste the full Cookie header from editor.pascal.app"
            aria-invalid={Boolean(saveError) || undefined}
            aria-describedby={saveError ? "pascalCookie-error" : undefined}
          />
          {saveError ? (
            <p id="pascalCookie-error" role="alert" className="text-destructive-foreground text-sm">
              {saveError}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void refresh()} disabled={busy || !cookie.trim() || !projectId.trim()}>
            <StableLabel idle="Test and save session" busy="Saving..." pending={busy} />
          </Button>
          <Button variant="ghost" onClick={() => void checkStatus()} disabled={checking}>
            <StableLabel idle="Check status" busy="Checking..." pending={checking} />
          </Button>
        </div>
        <ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-xs leading-relaxed">
          <li>Open editor.pascal.app and sign in.</li>
          <li>Open a project, then copy the project ID from the editor URL.</li>
          <li>Open DevTools, then Network, and copy the Cookie request header from any editor.pascal.app API call.</li>
          <li>Paste both values above and click Test and save session.</li>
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
