import { useState, type FormEvent } from "react"
import { StableLabel } from "@/components/stable-label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function LoginForm({
  error,
  busy,
  onSubmit,
  onErrorClear,
}: {
  error: string
  busy: boolean
  onSubmit: (key: string) => Promise<void>
  onErrorClear: () => void
}) {
  const [key, setKey] = useState("")

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    await onSubmit(key.trim())
  }

  return (
    <div className="login-shell">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="text-xs tracking-[0.05em] text-muted-foreground uppercase">WRouter</p>
          <CardTitle as="h1" className="text-xl">Sign in to the dashboard</CardTitle>
          <CardDescription>
            Enter the WRouter API key. It is the same key used by the custom provider in Kilo Code.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={handleSubmit}>
            <div className="grid gap-2">
              <Label htmlFor="loginKey">WRouter API key</Label>
              <Input
                id="loginKey"
                type="password"
                autoComplete="current-password"
                placeholder="Paste the gateway API key"
                value={key}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? "login-error" : undefined}
                onChange={(event) => {
                  setKey(event.target.value)
                  if (error) onErrorClear()
                }}
              />
            </div>
            {error ? (
              <Alert variant="destructive" id="login-error">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" disabled={busy}>
              <StableLabel idle="Sign in" busy="Checking..." pending={busy} />
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
