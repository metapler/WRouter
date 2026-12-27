import { useLayoutEffect, useRef, useState } from "react"
import { Lock } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/gelatin/button/button"
import { Sidebar as GelatinSidebar } from "@/components/gelatin/sidebar/sidebar"
import { SidebarBranch } from "@/components/gelatin/sidebar/sidebar-branch"
import { SidebarBranchContent } from "@/components/gelatin/sidebar/sidebar-branch-content"
import { SidebarBranchTrigger } from "@/components/gelatin/sidebar/sidebar-branch-trigger"
import { SidebarCard } from "@/components/gelatin/sidebar/sidebar-card"
import { SidebarCardHead } from "@/components/gelatin/sidebar/sidebar-card-head"
import { SidebarContent } from "@/components/gelatin/sidebar/sidebar-content"
import { SidebarCount } from "@/components/gelatin/sidebar/sidebar-count"
import { SidebarFooter } from "@/components/gelatin/sidebar/sidebar-footer"
import { SidebarGroup } from "@/components/gelatin/sidebar/sidebar-group"
import { SidebarGroupContent } from "@/components/gelatin/sidebar/sidebar-group-content"
import { SidebarGroupLabel } from "@/components/gelatin/sidebar/sidebar-group-label"
import { SidebarHeader } from "@/components/gelatin/sidebar/sidebar-header"
import { SidebarHeaderBar } from "@/components/gelatin/sidebar/sidebar-header-bar"
import { SidebarHeaderIdentity } from "@/components/gelatin/sidebar/sidebar-header-identity"
import { SidebarIdentityButton } from "@/components/gelatin/sidebar/sidebar-identity-button"
import { SidebarMenu } from "@/components/gelatin/sidebar/sidebar-menu"
import { SidebarMenuButton } from "@/components/gelatin/sidebar/sidebar-menu-button"
import { SidebarMenuItem } from "@/components/gelatin/sidebar/sidebar-menu-item"
import { SidebarMenuSubButton } from "@/components/gelatin/sidebar/sidebar-menu-sub-button"
import { SidebarMenuSubItem } from "@/components/gelatin/sidebar/sidebar-menu-sub-item"
import { SidebarSearchButton } from "@/components/gelatin/sidebar/sidebar-search-button"
import { chatbotProviders, isChatBotView, views, type ViewId } from "@/components/shell/nav"
import { sessionState } from "@/lib/session-status"
import type { AuthStatus } from "@/lib/api"
import type { FreecodeAuthStatus } from "@/components/freecode-panel"
import type { PascalAuthStatus } from "@/components/pascal-panel"

async function copyValue(value: string, success: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.success(success)
    return
  } catch {
    const field = document.createElement("textarea")
    field.value = value
    field.setAttribute("readonly", "")
    field.style.position = "fixed"
    field.style.left = "-9999px"
    document.body.append(field)
    field.select()
    const copied = document.execCommand("copy")
    field.remove()
    if (copied) {
      toast.success(success)
      return
    }
    toast.error("Could not copy. Select the value and copy it manually.")
  }
}

function fitMaskedKey(node: HTMLElement, value: string) {
  if (!value) return "-"
  const mask = "•"
  let prefix = value.slice(0, Math.min(8, value.length))
  node.textContent = prefix
  while (prefix.length > 1 && node.scrollWidth > node.clientWidth) {
    prefix = prefix.slice(0, -1)
    node.textContent = prefix
  }
  let hidden = ""
  while (hidden.length < 240) {
    const next = `${prefix}${hidden}${mask}`
    node.textContent = next
    if (node.scrollWidth > node.clientWidth) break
    hidden += mask
  }
  return `${prefix}${hidden}`
}

function CopyValue({
  value,
  display,
  label,
  success,
}: {
  value: string
  display?: string
  label: string
  success: string
}) {
  return (
    <button
      type="button"
      className="api-copy font-mono"
      aria-label={label}
      disabled={!value}
      onClick={() => void copyValue(value, success)}
    >
      {display ?? value}
    </button>
  )
}

function MaskedApiKey({ value }: { value: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [display, setDisplay] = useState(() => (value ? `${value.slice(0, 8)}…` : "-"))

  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return

    const update = () => {
      setDisplay(fitMaskedKey(node, value))
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    void document.fonts?.ready.then(update)
    return () => observer.disconnect()
  }, [value])

  return (
    <button
      ref={ref}
      type="button"
      className="api-copy font-mono"
      aria-label="Copy API key"
      disabled={!value}
      onClick={() => void copyValue(value, "API key copied.")}
    >
      {display}
    </button>
  )
}

export function Sidebar({
  view,
  onView,
  onSearch,
  onLock,
  baseUrl,
  currentKey,
  openferenceAuth,
  freecodeAuth,
  pascalAuth,
  authPending,
  providerCount,
  errorCount,
}: {
  view: ViewId
  onView: (view: ViewId) => void
  onSearch: () => void
  onLock: () => void
  baseUrl: string
  currentKey: string
  openferenceAuth: AuthStatus | null
  freecodeAuth: FreecodeAuthStatus | null
  pascalAuth: PascalAuthStatus | null
  authPending: boolean
  providerCount: number
  errorCount: number
}) {
  const [chatbotOpen, setChatbotOpen] = useState(false)
  const OverviewIcon = views.find((item) => item.id === "overview")!.icon
  const ChatBotIcon = views.find((item) => item.id === "chatbot")!.icon
  const DirectIcon = views.find((item) => item.id === "direct")!.icon
  const TestIcon = views.find((item) => item.id === "test")!.icon
  const LogsIcon = views.find((item) => item.id === "logs")!.icon
  const openferenceState = sessionState(openferenceAuth, authPending)
  const freecodeState = sessionState(freecodeAuth, authPending)
  const pascalState = sessionState(pascalAuth, authPending)
  const readyCount = Number(openferenceState === "valid") + Number(freecodeState === "valid") + Number(pascalState === "valid")
  const checking = openferenceState === "checking" || freecodeState === "checking" || pascalState === "checking"

  return (
    <GelatinSidebar collapsible="icon">
      <SidebarHeader>
        <SidebarHeaderBar>
          <SidebarHeaderIdentity>
            <SidebarIdentityButton
              name="WRouter"
              detail="Local gateway"
              tooltip="WRouter"
            >
              <span className="shop-icon" aria-hidden="true" />
            </SidebarIdentityButton>
          </SidebarHeaderIdentity>
        </SidebarHeaderBar>
        <SidebarSearchButton onSearch={onSearch} shortcut={null} tooltip="Search">
          Search
        </SidebarSearchButton>
      </SidebarHeader>
      <SidebarContent className="gap-1">
        <SidebarGroup className="gap-0.5 p-1.5">
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={view === "overview"}
                  tooltip="Overview"
                  onClick={() => onView("overview")}
                >
                  <OverviewIcon />
                  <span>Overview</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
          <SidebarGroupLabel>Provider</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarBranch open={chatbotOpen} onOpenChange={setChatbotOpen}>
                <SidebarBranchTrigger
                  isActive={isChatBotView(view)}
                  tooltip="ChatBot"
                  onClick={() => onView("chatbot")}
                >
                  <ChatBotIcon />
                  <span>ChatBot</span>
                </SidebarBranchTrigger>
                <SidebarCount tone={!checking && readyCount !== chatbotProviders.length ? "warning" : "total"}>
                  {checking ? "…" : `${readyCount}/${chatbotProviders.length}`}
                </SidebarCount>
                <SidebarBranchContent>
                  {chatbotProviders.map((provider) => {
                    const Icon = provider.icon
                    const state = provider.id === "openference" ? openferenceState : provider.id === "freecode" ? freecodeState : pascalState
                    const label = state === "valid" ? "Valid" : state === "checking" ? "Checking" : "Check"
                    return (
                      <SidebarMenuSubItem key={provider.id}>
                        <SidebarMenuSubButton
                          isActive={view === provider.id}
                          tooltip={provider.label}
                          render={<button type="button" />}
                          onClick={() => onView(provider.id)}
                        >
                          <Icon />
                          <span>{provider.label}</span>
                        </SidebarMenuSubButton>
                        <SidebarCount tone={state === "valid" || state === "checking" ? "plain" : "warning"}>
                          {label}
                        </SidebarCount>
                      </SidebarMenuSubItem>
                    )
                  })}
                </SidebarBranchContent>
              </SidebarBranch>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={view === "direct"}
                  tooltip="Direct API"
                  onClick={() => onView("direct")}
                >
                  <DirectIcon />
                  <span>Direct API</span>
                </SidebarMenuButton>
                <SidebarCount>{providerCount}</SidebarCount>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={view === "test"}
                  tooltip="Test Model"
                  onClick={() => onView("test")}
                >
                  <TestIcon />
                  <span>Test Model</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={view === "logs"}
                  tooltip="Logs"
                  onClick={() => onView("logs")}
                >
                  <LogsIcon />
                  <span>Logs</span>
                </SidebarMenuButton>
                {errorCount ? <SidebarCount tone="warning">{errorCount}</SidebarCount> : null}
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarCard className="gap-1.5">
          <SidebarCardHead>API Access</SidebarCardHead>
          <div className="grid gap-1">
            <div className="grid gap-0.5">
              <p className="text-xs text-muted-foreground">Base URL</p>
              <CopyValue
                value={baseUrl}
                label="Copy base URL"
                success="Base URL copied."
              />
            </div>
            <div className="grid gap-0.5">
              <p className="text-xs text-muted-foreground">API key</p>
              <MaskedApiKey value={currentKey} />
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={onLock}>
            <Lock size={14} />
            Lock the Dashboard
          </Button>
        </SidebarCard>
      </SidebarFooter>
    </GelatinSidebar>
  )
}
