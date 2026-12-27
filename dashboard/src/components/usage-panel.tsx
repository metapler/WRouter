import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { formatNumber, type UsagePayload } from "@/lib/api"

export function UsagePanel({
  usage,
  error,
  onRefresh,
}: {
  usage: UsagePayload | null
  error: string
  onRefresh: () => Promise<void>
}) {
  const [showRaw, setShowRaw] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  async function refresh() {
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }
  const items = [
    ["Requests today", formatNumber(usage?.usage?.todayRequests)],
    ["Tokens this week", formatNumber(usage?.activity?.weekTokens)],
    ["Total requests", formatNumber(usage?.usage?.totalRequests)],
    ["Total tokens", formatNumber(usage?.usage?.totalTokens)],
    ["Total cost", usage ? "$" + formatNumber(usage.usage?.totalCost) : "-"],
    ["Credit balance", usage ? "$" + formatNumber(usage.credits?.balanceUsd) : "-"],
    ["Max RPM", formatNumber(usage?.limits?.maxRpm)],
    ["Weekly reset", usage?.limits?.weeklyResetAt || (usage ? "Not reported" : "-")],
  ]

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Usage and quota</CardTitle>
          <CardDescription>Openference account usage and credit.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={refreshing}>
          {refreshing ? "Refreshing..." : "Refresh"}
        </Button>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error ? (
          <p className="text-destructive-foreground text-sm">
            {error} Check the Openference session, then click Refresh.
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-black/20 px-3 py-2">
              <div className="text-muted-foreground text-xs uppercase tracking-[0.04em]">{label}</div>
              <div className="mt-1 text-lg font-semibold">{value}</div>
            </div>
          ))}
        </div>
        <Button variant="ghost" className="w-fit" onClick={() => setShowRaw((v) => !v)}>
          {showRaw ? "Hide full usage response" : "Show full usage response"}
        </Button>
        {showRaw ? (
          <ScrollArea className="h-64 rounded-2xl border">
            <pre className="p-3 text-xs">{JSON.stringify(usage, null, 2)}</pre>
          </ScrollArea>
        ) : null}
      </CardContent>
    </Card>
  )
}
