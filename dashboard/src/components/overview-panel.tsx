import { toast } from "sonner"

import { ApiKeyPanel } from "@/components/api-key-panel"
import { CopyButton } from "@/components/copy-button"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { ViewId } from "@/components/shell/nav"
import type { ModelInfo } from "@/lib/api"
import { bridgeBaseUrl } from "@/lib/gateway"

async function copyModelId(id: string) {
  try {
    await navigator.clipboard.writeText(id)
    toast.success("Model ID copied.")
  } catch {
    toast.error("Could not copy. Select the value and copy it manually.")
  }
}

export function OverviewPanel({
  keyPreview,
  currentKey,
  models,
  onOpen,
  onKeyRotated,
}: {
  keyPreview: string
  currentKey: string
  models: ModelInfo[]
  onOpen: (view: ViewId) => void
  onKeyRotated: () => Promise<void>
}) {
  const baseUrl = bridgeBaseUrl()

  return (
    <div className="grid gap-3">
      <Card>
        <CardHeader>
          <CardTitle>Gateway connection</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="rounded-2xl bg-black/20 px-3 py-2">
            <div className="text-muted-foreground text-xs uppercase tracking-[0.04em]">Base URL</div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <code className="font-mono text-sm">{baseUrl}</code>
              <CopyButton value={baseUrl} label="Copy base URL" copiedLabel="Base URL copied." iconOnly />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-black/20 px-3 py-2">
              <div className="text-muted-foreground text-xs uppercase tracking-[0.04em]">Provider API</div>
              <div className="mt-1 text-sm font-medium">OpenAI Compatible</div>
            </div>
            <div className="rounded-2xl bg-black/20 px-3 py-2">
              <div className="text-muted-foreground text-xs uppercase tracking-[0.04em]">WRouter API key</div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <code className="font-mono text-sm">{keyPreview || "-"}</code>
                <CopyButton
                  value={currentKey}
                  label="Copy current key"
                  copiedLabel="Current API key copied to the clipboard."
                  disabled={!currentKey}
                  iconOnly
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <CardTitle>Available models</CardTitle>
          <Button variant="outline" size="sm" onClick={() => onOpen("test")}>
            Test Model
          </Button>
        </CardHeader>
        <CardContent className="grid gap-2">
          {models.length === 0 ? (
            <p className="text-muted-foreground text-sm">No models in the catalog yet.</p>
          ) : (
            models.map((model) => (
              <div key={model.id} className="model-row flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2">
                <div>
                  <button
                    type="button"
                    className="model-name font-mono text-sm font-medium"
                    onClick={() => void copyModelId(model.id)}
                  >
                    {model.name || model.id}
                  </button>
                  <code className="text-muted-foreground text-xs">{model.id}</code>
                </div>
                <Badge variant="secondary">{model.owned_by || "gateway"}</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rotate key</CardTitle>
        </CardHeader>
        <CardContent>
          <ApiKeyPanel onRotated={onKeyRotated} embedded />
        </CardContent>
      </Card>
    </div>
  )
}
