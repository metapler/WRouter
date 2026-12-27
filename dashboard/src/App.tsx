import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { AuthPanel } from "@/components/auth-panel"
import { ChatBotCatalog } from "@/components/chatbot-catalog"
import { FreecodePanel, type FreecodeAuthStatus } from "@/components/freecode-panel"
import { PascalPanel, type PascalAuthStatus } from "@/components/pascal-panel"
import { LoginForm } from "@/components/login-form"
import { LogsPanel } from "@/components/logs-panel"
import { OverviewPanel } from "@/components/overview-panel"
import { ProvidersPanel } from "@/components/providers-panel"
import { QuickTestPanel } from "@/components/quick-test-panel"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { CommandMenu } from "@/components/shell/command-menu"
import { pageCopy, type ViewId } from "@/components/shell/nav"
import { SidebarInset } from "@/components/gelatin/sidebar/sidebar-inset"
import { SidebarProvider } from "@/components/gelatin/sidebar/sidebar-provider"
import { SidebarTrigger } from "@/components/gelatin/sidebar/sidebar-trigger"
import { Sidebar } from "@/components/shell/sidebar"
import { TabBar } from "@/components/shell/tabbar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { UsagePanel } from "@/components/usage-panel"
import {
  api,
  getToken,
  setToken,
  setUnauthorizedHandler,
  type AuthStatus,
  type KeysStatus,
  type ModelInfo,
  type Provider,
  type UsagePayload,
} from "@/lib/api"
import { bridgeBaseUrl } from "@/lib/gateway"

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getToken()))
  const [loginError, setLoginError] = useState("")
  const [loginBusy, setLoginBusy] = useState(false)
  const [view, setView] = useState<ViewId>("overview")
  const [searchOpen, setSearchOpen] = useState(false)
  const [auth, setAuth] = useState<AuthStatus | null>(null)
  const [freecodeAuth, setFreecodeAuth] = useState<FreecodeAuthStatus | null>(null)
  const [pascalAuth, setPascalAuth] = useState<PascalAuthStatus | null>(null)
  const [usage, setUsage] = useState<UsagePayload | null>(null)
  const [usageError, setUsageError] = useState("")
  const [keyPreview, setKeyPreview] = useState("")
  const [providers, setProviders] = useState<Provider[]>([])
  const [models, setModels] = useState<ModelInfo[]>([])
  const [errorCount, setErrorCount] = useState(0)
  const [loadPending, setLoadPending] = useState(Boolean(getToken()))
  const [loadError, setLoadError] = useState("")
  const [lockOpen, setLockOpen] = useState(false)

  const lock = useCallback((message = "") => {
    setToken("")
    setAuthed(false)
    setLoginError(message)
    setAuth(null)
    setFreecodeAuth(null)
    setPascalAuth(null)
    setLoadPending(false)
    setLoadError("")
    setLockOpen(false)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => lock("API key is wrong or was rotated. Enter the latest key."))
    return () => setUnauthorizedHandler(null)
  }, [lock])

  const loadAuth = useCallback(async () => {
    setAuth(await api<AuthStatus>("/api/admin/auth"))
  }, [])

  const loadFreecodeAuth = useCallback(async () => {
    setFreecodeAuth(await api<FreecodeAuthStatus>("/api/admin/freecode/auth"))
  }, [])

  const loadPascalAuth = useCallback(async () => {
    setPascalAuth(await api<PascalAuthStatus>("/api/admin/pascal/auth"))
  }, [])

  const loadUsage = useCallback(async (force = false) => {
    try {
      setUsage(await api<UsagePayload>("/api/admin/usage" + (force ? "?refresh=1" : "")))
      setUsageError("")
      return true
    } catch (err) {
      setUsageError(err instanceof Error ? err.message : "Failed to load usage")
      return false
    }
  }, [])

  const loadKeys = useCallback(async () => {
    const data = await api<KeysStatus>("/api/admin/keys")
    setKeyPreview(data.bridgeTokenPreview || "")
  }, [])

  const loadProviders = useCallback(async () => {
    const data = await api<{ providers: Provider[] }>("/api/admin/providers")
    setProviders(data.providers || [])
  }, [])

  const loadModels = useCallback(async () => {
    const data = await api<{ data: ModelInfo[] }>("/v1/models")
    setModels(data.data || [])
  }, [])

  const loadLogs = useCallback(async () => {
    const data = await api<{ entries: Array<{ level: string }> }>("/api/admin/logs?limit=400")
    setErrorCount((data.entries || []).filter((entry) => entry.level === "error").length)
  }, [])

  const loadAll = useCallback(async () => {
    setLoadPending(true)
    const jobs: Array<[string, () => Promise<void>]> = [
      ["Openference status", loadAuth],
      ["freecode status", loadFreecodeAuth],
      ["Pascal status", loadPascalAuth],
      ["API key", loadKeys],
      ["providers", loadProviders],
      ["models", loadModels],
      ["logs", loadLogs],
    ]
    const [results, usageOk] = await Promise.all([
      Promise.allSettled(jobs.map(([, load]) => load())),
      loadUsage(),
    ])
    if (!getToken()) {
      setLoadPending(false)
      return
    }
    const failed = jobs.filter((_, index) => results[index]?.status === "rejected").map(([label]) => label)
    if (!usageOk) failed.push("usage")
    setLoadError(
      failed.length
        ? `Could not load ${failed.join(", ")}. The dashboard session is still open.`
        : "",
    )
    setLoadPending(false)
  }, [loadAuth, loadFreecodeAuth, loadPascalAuth, loadKeys, loadLogs, loadModels, loadProviders, loadUsage])

  useEffect(() => {
    if (!authed) return
    void loadAll()
  }, [authed, loadAll])

  useEffect(() => {
    if (!authed) return
    const timer = window.setInterval(() => void loadLogs(), 2000)
    return () => window.clearInterval(timer)
  }, [authed, loadLogs])

  async function login(key: string) {
    setLoginError("")
    if (!key) {
      setLoginError("API key is required")
      return
    }
    setLoginBusy(true)
    setToken(key)
    try {
      await api("/api/admin/keys")
      setLoadPending(true)
      setAuthed(true)
    } catch (err) {
      lock(err instanceof Error ? err.message : "Sign-in failed")
    } finally {
      setLoginBusy(false)
    }
  }

  async function copyBaseUrl() {
    try {
      await navigator.clipboard.writeText(bridgeBaseUrl())
      toast.success("Base URL copied.")
    } catch {
      toast.error("Could not copy. Select the value and copy it manually.")
    }
  }

  if (!authed) {
    return (
      <>
        <div className="bars" aria-hidden="true" />
        <LoginForm
          error={loginError}
          busy={loginBusy}
          onSubmit={login}
          onErrorClear={() => setLoginError("")}
        />
      </>
    )
  }

  const copy = pageCopy[view]

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="bars" aria-hidden="true" />
      <div className="shell">
        <SidebarProvider contained>
          <Sidebar
            view={view}
            onView={setView}
            onSearch={() => setSearchOpen(true)}
            onLock={() => setLockOpen(true)}
            baseUrl={bridgeBaseUrl()}
            currentKey={getToken()}
            openferenceAuth={auth}
            freecodeAuth={freecodeAuth}
            pascalAuth={pascalAuth}
            authPending={loadPending}
            providerCount={providers.length}
            errorCount={errorCount}
          />
          <SidebarInset id="main" className="main" tabIndex={-1}>
          <header className="page-head">
            <div className="page-head-bar">
              <SidebarTrigger className="page-sidebar-trigger" />
              <p className="text-xs tracking-[0.05em] text-muted-foreground uppercase">WRouter / {copy.crumb}</p>
            </div>
            <h1 className="text-3xl">{copy.title}</h1>
            <p>{copy.description}</p>
          </header>
          {loadError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{loadError}</span>
                <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={loadPending}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}
          {view === "overview" ? (
            <OverviewPanel
              keyPreview={keyPreview}
              currentKey={getToken()}
              models={models}
              onOpen={setView}
              onKeyRotated={loadKeys}
            />
          ) : null}
          {view === "chatbot" ? (
            <ChatBotCatalog
              openferenceAuth={auth}
              freecodeAuth={freecodeAuth}
              pascalAuth={pascalAuth}
              authPending={loadPending}
              onOpen={setView}
            />
          ) : null}
          {view === "openference" ? (
            <div className="grid gap-3">
              <AuthPanel
                auth={auth}
                authPending={loadPending}
                onReload={async () => {
                  await loadAuth()
                  await loadUsage(true)
                }}
              />
              <UsagePanel
                usage={usage}
                error={usageError}
                onRefresh={async () => {
                  await loadUsage(true)
                }}
              />
            </div>
          ) : null}
          {view === "freecode" ? (
            <FreecodePanel auth={freecodeAuth} authPending={loadPending} onReload={loadFreecodeAuth} />
          ) : null}
          {view === "pascal" ? (
            <PascalPanel auth={pascalAuth} authPending={loadPending} onReload={loadPascalAuth} />
          ) : null}
          {view === "direct" ? (
            <ProvidersPanel
              providers={providers}
              onReload={async () => {
                await Promise.all([loadProviders(), loadModels()])
              }}
            />
          ) : null}
          {view === "test" ? (
            <QuickTestPanel
              models={models}
              onOpen={setView}
              onFinished={() => void loadLogs()}
            />
          ) : null}
          {view === "logs" ? (
            <LogsPanel active={view === "logs"} onChanged={() => void loadLogs()} />
          ) : null}
          </SidebarInset>
        </SidebarProvider>
      </div>
      <TabBar view={view} onView={setView} onSearch={() => setSearchOpen(true)} />
      <CommandMenu
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onView={setView}
        onCopyBaseUrl={() => void copyBaseUrl()}
        onLock={() => setLockOpen(true)}
      />
      <ConfirmDialog
        open={lockOpen}
        title="Lock the Dashboard?"
        description="The dashboard will ask for the WRouter API key again. The gateway keeps running."
        confirmLabel="Lock the Dashboard"
        onCancel={() => setLockOpen(false)}
        onConfirm={() => {
          setLockOpen(false)
          lock()
        }}
      />
    </>
  )
}
