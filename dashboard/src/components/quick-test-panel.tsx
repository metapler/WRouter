import { useState } from "react"
import { toast } from "sonner"
import { StableLabel } from "@/components/stable-label"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { ViewId } from "@/components/shell/nav"
import { getToken, type ModelInfo } from "@/lib/api"
import { explainHttpFailure, explainThrown, type ExplainedError } from "@/lib/operator-error"

export function QuickTestPanel({
  models,
  onOpen,
  onFinished,
}: {
  models: ModelInfo[]
  onOpen: (view: ViewId) => void
  onFinished?: () => void
}) {
  const [model, setModel] = useState(models[0]?.id || "DeepSeek-V4.1-Flash-1214-Free")
  const [prompt, setPrompt] = useState(`Answer with just one word: "true"`)
  const [result, setResult] = useState("")
  const [failure, setFailure] = useState<ExplainedError | null>(null)
  const [busy, setBusy] = useState(false)

  const selected = models.some((item) => item.id === model) ? model : models[0]?.id || model

  async function run() {
    setBusy(true)
    setResult("")
    setFailure(null)
    const started = Date.now()
    try {
      const res = await fetch("/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + getToken(), "Content-Type": "application/json" },
        body: JSON.stringify({
          model: selected,
          messages: [{ role: "user", content: prompt || 'Answer with just one word: "true"' }],
          stream: true,
        }),
      })
      if (!res.ok) {
        const explained = explainHttpFailure(res.status, await res.text())
        setFailure(explained)
        toast.error(explained.summary)
        return
      }
      const reader = res.body?.getReader()
      if (!reader) throw new Error("Stream is not available")
      const decoder = new TextDecoder()
      let buffer = ""
      let output = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let sep
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const block = buffer.slice(0, sep)
          buffer = buffer.slice(sep + 2)
          for (const line of block.split("\n")) {
            if (!line.startsWith("data:") || line.slice(5).trim() === "[DONE]") continue
            try {
              const json = JSON.parse(line.slice(5).trim()) as {
                choices?: Array<{ delta?: { content?: string } }>
              }
              output += json.choices?.[0]?.delta?.content ?? ""
              setResult(output)
            } catch {
              /* ignore incomplete chunks */
            }
          }
        }
      }
      toast.success(`Reply received in ${Date.now() - started} ms`)
    } catch (err) {
      const explained = explainThrown(err)
      setFailure(explained)
      toast.error(explained.summary)
    } finally {
      setBusy(false)
      onFinished?.()
    }
  }

  return (
    <Card>
      <CardContent className="test-layout">
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label id="testModel-label" htmlFor="testModel">Model</Label>
            <Select value={selected} onValueChange={(value) => value && setModel(value)}>
              <SelectTrigger id="testModel" className="w-full" aria-labelledby="testModel-label">
                <SelectValue placeholder="Choose a model" />
              </SelectTrigger>
              <SelectContent>
                {models.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name || item.id}
                    {item.name && item.name !== item.id ? ` (${item.id})` : ""}
                    {item.owned_by ? ` · ${item.owned_by}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="testPrompt">Prompt</Label>
            <Textarea id="testPrompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
          </div>
          <Button className="w-fit" onClick={() => void run()} disabled={busy}>
            <StableLabel idle="Send test" busy="Sending..." pending={busy} />
          </Button>
        </div>
        <div className="test-reply">
          {failure ? (
            <Alert variant="destructive">
              <AlertTitle>Test failed</AlertTitle>
              <AlertDescription className="grid gap-2">
                <p>{failure.summary}</p>
                <p>{failure.next}</p>
                <div className="flex flex-wrap gap-2">
                  {failure.action === "openference" ? (
                    <Button variant="outline" size="sm" onClick={() => onOpen("openference")}>
                      Open Openference
                    </Button>
                  ) : null}
                  {failure.action === "freecode" ? (
                    <Button variant="outline" size="sm" onClick={() => onOpen("freecode")}>
                      Open freecode.sh
                    </Button>
                  ) : null}
                  {failure.action === "pascal" ? (
                    <Button variant="outline" size="sm" onClick={() => onOpen("pascal")}>
                      Open Pascal
                    </Button>
                  ) : null}
                  {failure.action === "logs" || failure.action === "openference" || failure.action === "freecode" || failure.action === "pascal" ? (
                    <Button variant="outline" size="sm" onClick={() => onOpen("logs")}>
                      Open Logs
                    </Button>
                  ) : null}
                </div>
                {failure.detail ? (
                  <details>
                    <summary className="cursor-pointer text-muted-foreground">Technical detail</summary>
                    <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">{failure.detail}</pre>
                  </details>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : result ? (
            <pre className="text-sm whitespace-pre-wrap">{result}</pre>
          ) : (
            <p className="text-muted-foreground text-sm">The response will appears here.</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
