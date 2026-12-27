import { customModelEntries, findProviderByModel, supportsReasoning } from "../providers/store.js"
import { forwardOpenAICompletions } from "../providers/openai-proxy.js"
import { chatLog } from "../util/chat-log.js"

export async function listModels(registry, customProviders) {
  return {
    object: "list",
    data: [...await registry.listModels(), ...customModelEntries(customProviders)],
  }
}

export async function routeCompletions({ req, res, body, cors, registry, customProviders, log }) {
  const requested = String(body?.model ?? "").trim()
  const custom = findProviderByModel(customProviders, requested)
  if (custom) {
    if (req.chatTrace) req.chatTrace.route = `custom:${custom.name}`
    chatLog(req, "info", `route · custom:${custom.name} · model=${requested || "-"}`)
    return forwardOpenAICompletions({
      req,
      res,
      body,
      cors,
      baseUrl: custom.baseUrl,
      apiKey: custom.apiKey,
      model: requested,
      log,
      label: custom.name,
      defaultEffort: supportsReasoning(requested) ? "medium" : "",
    })
  }
  const adapter = registry.findByModel(requested) ?? registry.defaultAdapter()
  if (req.chatTrace) req.chatTrace.route = adapter.id
  chatLog(req, "info", `route · ${adapter.id} · model=${requested || "-"}`)
  return adapter.chatCompletions(req, res, body, cors)
}
