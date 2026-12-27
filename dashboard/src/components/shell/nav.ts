import {
  Bot,
  Cable,
  FlaskConical,
  LayoutGrid,
  ScrollText,
  Sparkles,
  Warehouse,
  Zap,
  type LucideIcon,
} from "lucide-react"

export type ViewId =
  | "overview"
  | "chatbot"
  | "openference"
  | "freecode"
  | "pascal"
  | "direct"
  | "test"
  | "logs"

export type ChatBotProviderId = "openference" | "freecode" | "pascal"

export const views: Array<{ id: ViewId; label: string; icon: LucideIcon }> = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "chatbot", label: "ChatBot", icon: Bot },
  { id: "openference", label: "Openference", icon: Sparkles },
  { id: "freecode", label: "freecode.sh", icon: Zap },
  { id: "pascal", label: "Pascal", icon: Warehouse },
  { id: "direct", label: "Direct API", icon: Cable },
  { id: "test", label: "Test Model", icon: FlaskConical },
  { id: "logs", label: "Logs", icon: ScrollText },
]

export const tabViews = views.filter((item) => item.id !== "openference" && item.id !== "freecode" && item.id !== "pascal")

export const chatbotProviders: Array<{
  id: ChatBotProviderId
  label: string
  description: string
  icon: LucideIcon
}> = [
  {
    id: "openference",
    label: "Openference",
    description: "Session token for chat.openference.com and usage quota.",
    icon: Sparkles,
  },
  {
    id: "freecode",
    label: "freecode.sh",
    description: "Session cookie for freecode.sh workspace models.",
    icon: Zap,
  },
  {
    id: "pascal",
    label: "Pascal",
    description: "Session cookie for editor.pascal.app. Default model kimi-k3-1-pro, effort low.",
    icon: Warehouse,
  },
]

export function isChatBotView(view: ViewId) {
  return view === "chatbot" || view === "openference" || view === "freecode" || view === "pascal"
}

export const pageCopy: Record<ViewId, { title: string; description: string; crumb: string }> = {
  overview: {
    title: "Overview",
    description: "Gateway status, API key, and the model catalog used by clients.",
    crumb: "Overview",
  },
  chatbot: {
    title: "ChatBot",
    description: "Choose a chatbot source. Each provider has its own session page.",
    crumb: "Provider / ChatBot",
  },
  openference: {
    title: "Openference",
    description: "Manage the Openference session, Cloudflare clearance, and usage.",
    crumb: "Provider / ChatBot / Openference",
  },
  freecode: {
    title: "freecode.sh",
    description: "Manage the freecode.sh session and available workspace models.",
    crumb: "Provider / ChatBot / freecode.sh",
  },
  pascal: {
    title: "Pascal",
    description: "Manage the Pascal session. Completions use kimi-k3-1-pro with effort low.",
    crumb: "Provider / ChatBot / Pascal",
  },
  direct: {
    title: "Direct API",
    description: "OpenAI-compatible custom providers routed by Model ID.",
    crumb: "Provider / Direct API",
  },
  test: {
    title: "Test Model",
    description: "Send a prompt through the gateway and read the reply.",
    crumb: "Test Model",
  },
  logs: {
    title: "Logs",
    description: "Request traces, adapter errors, and admin activity. Secrets are redacted.",
    crumb: "Logs",
  },
}
