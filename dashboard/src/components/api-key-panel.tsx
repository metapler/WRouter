import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CopyButton } from "@/components/copy-button"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { api, setToken } from "@/lib/api"
import { bridgeBaseUrl } from "@/lib/gateway"

const KEY_PREFIX = "wrouter-"

function randomKeyPart() {
  const bytes = new Uint8Array(18)
  crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

function customKeyPart(value: string) {
  const trimmed = value.trim()
  return trimmed.startsWith(KEY_PREFIX) ? trimmed.slice(KEY_PREFIX.length) : trimmed
}

export function ApiKeyPanel({
  onRotated,
  embedded = false,
}: {
  onRotated: () => Promise<void>
  embedded?: boolean
}) {
  const [customKey, setCustomKey] = useState("")
  const [issued, setIssued] = useState("")
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  function generateKey() {
    setCustomKey(`${KEY_PREFIX}${randomKeyPart()}`)
  }

  async function rotate() {
    const part = customKeyPart(customKey)
    if (!part) {
      toast.error("Enter a custom API key or generate one first.")
      return
    }
    const token = `${KEY_PREFIX}${part}`
    if (token.length < 12) {
      toast.error("API key must be at least 12 characters.")
      return
    }
    setBusy(true)
    try {
      const data = await api<{ token: string; note: string }>("/api/admin/keys/bridge", {
        method: "POST",
        body: JSON.stringify({ token }),
      })
      setIssued(data.token)
      setToken(data.token)
      setCustomKey("")
      setConfirmOpen(false)
      toast.success("WRouter API key updated. Update the key in Kilo Code as well.")
      await onRotated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to rotate the API key")
    } finally {
      setBusy(false)
    }
  }

  const body = (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="customKey">Set a custom API key</Label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-lg border border-input bg-transparent dark:bg-input/30">
            <span className="shrink-0 px-2.5 font-mono text-sm text-muted-foreground">{KEY_PREFIX}</span>
            <Input
              id="customKey"
              type="text"
              autoComplete="off"
              spellCheck={false}
              className="rounded-none border-0 font-mono shadow-none focus-visible:ring-0"
              value={customKeyPart(customKey)}
              onChange={(e) => setCustomKey(e.target.value)}
              placeholder="custom-key"
            />
          </div>
          <Button type="button" variant="outline" onClick={generateKey}>
            Generate
          </Button>
        </div>
      </div>
      {/* {issued ? (
          <p className="text-muted-foreground text-sm">
            New key saved. Copy it now and update Kilo Code.
          </p>
        ) : null} */}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setConfirmOpen(true)}>Save key</Button>
        <CopyButton
          value={issued}
          label="Copy new key"
          copiedLabel="New API key copied to the clipboard."
          disabled={!issued}
          size="default"
        />
      </div>
    </div>
  )

  return (
    <>
      {embedded ? (
        body
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>WRouter API key</CardTitle>
            <CardDescription>
              Used by Kilo Code as the custom provider API key at {bridgeBaseUrl()}.
            </CardDescription>
          </CardHeader>
          <CardContent>{body}</CardContent>
        </Card>
      )}
      <ConfirmDialog
        open={confirmOpen}
        title="Save this API key?"
        description="Kilo Code and any other client using the current key will stop working until they use the new key."
        confirmLabel="Save key"
        busy={busy}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void rotate()}
      />
    </>
  )
}
