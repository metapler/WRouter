import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { chatbotProviders, type ChatBotProviderId } from "@/components/shell/nav"
import type { FreecodeAuthStatus } from "@/components/freecode-panel"
import type { PascalAuthStatus } from "@/components/pascal-panel"
import type { AuthStatus } from "@/lib/api"
import { sessionBadge, sessionState } from "@/lib/session-status"

export function ChatBotCatalog({
  openferenceAuth,
  freecodeAuth,
  pascalAuth,
  authPending,
  onOpen,
}: {
  openferenceAuth: AuthStatus | null
  freecodeAuth: FreecodeAuthStatus | null
  pascalAuth: PascalAuthStatus | null
  authPending: boolean
  onOpen: (id: ChatBotProviderId) => void
}) {
  const status = {
    openference: sessionState(openferenceAuth, authPending),
    freecode: sessionState(freecodeAuth, authPending),
    pascal: sessionState(pascalAuth, authPending),
  }

  return (
    <div className="chatbot-sources">
      {chatbotProviders.map((provider) => {
        const Icon = provider.icon
        const state = status[provider.id]
        return (
          <section key={provider.id} className="chatbot-source">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 text-[var(--leaf)]">
                <Icon size={18} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-medium">{provider.label}</h2>
                <p className="text-muted-foreground mt-1 text-sm">{provider.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={state === "valid" ? "default" : state === "checking" ? "secondary" : "destructive"}>
                {sessionBadge(state)}
              </Badge>
              <Button variant="outline" size="sm" onClick={() => onOpen(provider.id)}>
                Open {provider.label}
              </Button>
            </div>
          </section>
        )
      })}
    </div>
  )
}
