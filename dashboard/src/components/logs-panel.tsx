import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CopyButton } from "@/components/copy-button"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { api } from "@/lib/api"
import { explainLogText } from "@/lib/operator-error"

export type LogEntry = {
  id: number
  ts: string
  level: "debug" | "info" | "warn" | "error"
  message: string
  reqId?: string
  method?: string
  path?: string
  status?: number
  ms?: number
  model?: string
  error?: string
  route?: string
  stream?: boolean
  messages?: number
  tools?: number
  reasoning?: string
  upstreamStatus?: number
  ttfb?: number
  bytes?: number
  outcome?: string
  tokenIn?: number
  tokenCached?: number
  tokenOut?: number
  contentType?: string
}

function detailLine(entry: LogEntry) {
  const parts = [
    entry.route ? `route=${entry.route}` : "",
    typeof entry.stream === "boolean" ? `stream=${entry.stream ? "yes" : "no"}` : "",
    typeof entry.messages === "number" ? `messages=${entry.messages}` : "",
    typeof entry.tools === "number" ? `tools=${entry.tools}` : "",
    entry.reasoning ? `reasoning=${entry.reasoning}` : "",
    typeof entry.upstreamStatus === "number" ? `upstream=${entry.upstreamStatus}` : "",
    typeof entry.ttfb === "number" ? `ttfb=${entry.ttfb}ms` : "",
    typeof entry.bytes === "number" ? `bytes=${entry.bytes}` : "",
    typeof entry.tokenIn === "number" || typeof entry.tokenCached === "number" || typeof entry.tokenOut === "number"
      ? `in=${entry.tokenIn ?? "n/a"} · cached=${entry.tokenCached ?? "n/a"} · out=${entry.tokenOut ?? "n/a"}`
      : "",
    entry.outcome ? entry.outcome : "",
  ].filter(Boolean)
  return parts.join(" · ")
}

export function LogsPanel({
  active,
  onChanged,
}: {
  active: boolean
  onChanged?: () => void
}) {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [level, setLevel] = useState("all")
  const [query, setQuery] = useState("")
  const [auto, setAuto] = useState(true)
  const [error, setError] = useState("")
  const [clearOpen, setClearOpen] = useState(false)
  const [clearing, setClearing] = useState(false)
  const paneRef = useRef<HTMLDivElement>(null)
  const jumpError = useRef(false)

  async function load() {
    try {
      const params = new URLSearchParams({ limit: "400" })
      if (level !== "all") params.set("level", level)
      if (query.trim()) params.set("q", query.trim())
      const data = await api<{ entries: LogEntry[] }>("/api/admin/logs?" + params.toString())
      setEntries(data.entries || [])
      setError("")
      onChanged?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load logs")
    }
  }

  useEffect(() => {
    if (!active) return
    void load()
    if (!auto) return
    const timer = window.setInterval(() => void load(), 2000)
    return () => window.clearInterval(timer)
  }, [active, auto, level, query])

  const counts = useMemo(() => {
    return entries.reduce(
      (acc, entry) => {
        acc[entry.level] = (acc[entry.level] || 0) + 1
        return acc
      },
      { debug: 0, info: 0, warn: 0, error: 0 } as Record<string, number>,
    )
  }, [entries])

  const newestFirst = useMemo(() => [...entries].reverse(), [entries])

  useEffect(() => {
    if (!jumpError.current) return
    const pane = paneRef.current?.querySelector("[data-slot=scroll-area-viewport]")
    const target = paneRef.current?.querySelector("[data-latest-error=true]")
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: "nearest" })
      jumpError.current = false
    } else if (pane instanceof HTMLElement) {
      pane.scrollTop = 0
    }
  }, [newestFirst, level])

  function showLatestError() {
    jumpError.current = true
    if (level !== "error") setLevel("error")
    else {
      const target = paneRef.current?.querySelector("[data-latest-error=true]")
      if (target instanceof HTMLElement) target.scrollIntoView({ block: "nearest" })
      jumpError.current = false
    }
  }

  async function clear() {
    setClearing(true)
    try {
      await api("/api/admin/logs/clear", { method: "POST", body: "{}" })
      setClearOpen(false)
      toast.success("Logs cleared.")
      await load()
      onChanged?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to clear logs")
    } finally {
      setClearing(false)
    }
  }

  const logText = newestFirst
    .map((entry) => {
      const details = detailLine(entry)
      return `${entry.ts} ${entry.level.toUpperCase()} ${entry.message}${details ? ` | ${details}` : ""}`
    })
    .join("\n")

  return (
    <Card className="logs-card">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Request log</CardTitle>
          <CardDescription>
            Tokens and cookies are redacted.
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Refresh
          </Button>
          <CopyButton value={logText} label="Copy" copiedLabel="Logs copied." disabled={entries.length === 0} />
          <Button variant="ghost" size="sm" onClick={() => setClearOpen(true)}>
            Clear
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Label id="logsLevel-label" htmlFor="logsLevel" className="sr-only">
            Level
          </Label>
          <Select value={level} onValueChange={(value) => value && setLevel(value)}>
            <SelectTrigger id="logsLevel" className="w-36" aria-labelledby="logsLevel-label">
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
              <SelectItem value="error">Error</SelectItem>
              <SelectItem value="warn">Warn</SelectItem>
              <SelectItem value="info">Info</SelectItem>
              <SelectItem value="debug">Debug</SelectItem>
            </SelectContent>
          </Select>
          <Label htmlFor="logsSearch" className="sr-only">
            Search logs
          </Label>
          <Input
            id="logsSearch"
            className="min-w-0 w-full text-sm sm:max-w-xs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search path, model, route, or request id"
          />
          <Button variant={auto ? "default" : "outline"} size="sm" onClick={() => setAuto((value) => !value)}>
            {auto ? "Auto refresh on" : "Auto refresh off"}
          </Button>
          <Button variant="outline" size="sm" onClick={showLatestError}>
            Latest error
          </Button>
          <Badge variant="secondary">{entries.length} lines</Badge>
          <Badge variant={counts.error ? "destructive" : "secondary"}>
            {counts.error} {counts.error === 1 ? "error" : "errors"}
          </Badge>
        </div>
        {error ? <p className="text-destructive-foreground text-sm">{error}</p> : null}
        <div ref={paneRef} className="logs-pane h-[32rem] rounded-lg border">
        <ScrollArea className="h-full">
          <div className="grid gap-1 p-3 font-mono text-xs">
            {newestFirst.length === 0 ? (
              <p className="text-muted-foreground">No logs yet.</p>
            ) : (
              newestFirst.map((entry, index) => {
                const details = detailLine(entry)
                const explained = entry.level === "error" ? explainLogText(entry.message, entry.error) : null
                const latestError = entry.level === "error" && newestFirst.findIndex((item) => item.level === "error") === index
                return (
                <div
                  key={entry.id}
                  data-latest-error={latestError ? "true" : undefined}
                  className={
                    entry.level === "error"
                      ? "rounded-md bg-destructive/10 px-2 py-1 text-destructive-foreground"
                      : entry.level === "warn"
                        ? "rounded-md bg-muted px-2 py-1"
                        : "px-2 py-1"
                  }
                >
                  <span className="text-muted-foreground">{entry.ts}</span>{" "}
                  <span className="font-semibold uppercase">{entry.level}</span>{" "}
                  <span>{explained ? explained.summary : entry.message}</span>
                  {entry.reqId ? <span className="text-muted-foreground"> · {entry.reqId}</span> : null}
                  {typeof entry.ms === "number" ? <span className="text-muted-foreground"> · {entry.ms} ms</span> : null}
                  {entry.model ? <span className="text-muted-foreground"> · {entry.model}</span> : null}
                  {explained ? <div className="mt-1">{explained.next}</div> : null}
                  {details ? <div className="text-muted-foreground mt-0.5">{details}</div> : null}
                  {explained?.detail ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-muted-foreground">Technical detail</summary>
                      <div className="mt-1 whitespace-pre-wrap">{explained.detail}</div>
                    </details>
                  ) : entry.error ? (
                    entry.error.trim().startsWith("{") ? (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-muted-foreground">Technical detail</summary>
                        <div className="mt-1 whitespace-pre-wrap">{entry.error}</div>
                      </details>
                    ) : (
                      <div className="mt-1 whitespace-pre-wrap">{entry.error}</div>
                    )
                  ) : null}
                </div>
                )
              })
            )}
          </div>
        </ScrollArea>
        </div>
      </CardContent>
      <ConfirmDialog
        open={clearOpen}
        title="Clear logs?"
        description="Request traces on this gateway will be removed. This cannot be undone."
        confirmLabel="Clear logs"
        confirmVariant="destructive"
        busy={clearing}
        onCancel={() => setClearOpen(false)}
        onConfirm={() => void clear()}
      />
    </Card>
  )
}
