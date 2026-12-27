import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const CUSTOM_PROVIDERS_FILE = path.join(HERE, "..", "..", "data", "custom-providers.json")

export function customProvidersPath() {
  return process.env.CUSTOM_PROVIDERS_FILE || CUSTOM_PROVIDERS_FILE
}

export function maskSecret(value) {
  const s = String(value ?? "")
  if (!s) return ""
  return s.length <= 16 ? s.slice(0, 4) + "…" : s.slice(0, 12) + "…" + s.slice(-4)
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

export function normalizeBaseUrl(value) {
  const raw = String(value ?? "").trim()
  let parsed
  try {
    parsed = new URL(raw)
  } catch {
    throw httpError(400, "Invalid base URL")
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw httpError(400, "Base URL must use http or https")
  }
  return raw.replace(/\/+$/, "")
}

export function normalizeModels(value) {
  const list = Array.isArray(value)
    ? value
    : String(value ?? "").split(/[\n,]+/)
  const models = []
  const seen = new Set()
  for (const item of list) {
    const id = String(item ?? "").trim()
    if (!id) continue
    if (seen.has(id)) continue
    seen.add(id)
    models.push(id)
  }
  if (models.length === 0) throw httpError(400, "At least one Model ID is required")
  return models
}

function emptyStore() {
  return { providers: [] }
}

export function loadProviders(file = customProvidersPath()) {
  if (!fs.existsSync(file)) return emptyStore()
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"))
    const providers = Array.isArray(parsed?.providers) ? parsed.providers : []
    return {
      providers: providers
        .filter((p) => p && typeof p === "object")
        .map((p) => ({
          id: String(p.id ?? ""),
          name: String(p.name ?? "").trim(),
          baseUrl: String(p.baseUrl ?? "").replace(/\/+$/, ""),
          apiKey: String(p.apiKey ?? ""),
          models: Array.isArray(p.models) ? p.models.map((m) => String(m).trim()).filter(Boolean) : [],
        }))
        .filter((p) => p.id && p.name && p.baseUrl && p.models.length > 0),
    }
  } catch {
    return emptyStore()
  }
}

export function saveProviders(store, file = customProvidersPath()) {
  const dir = path.dirname(file)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, JSON.stringify({ providers: store.providers }, null, 2) + "\n", { mode: 0o600 })
  fs.renameSync(tmp, file)
}

export function publicProvider(provider) {
  return {
    id: provider.id,
    name: provider.name,
    baseUrl: provider.baseUrl,
    apiKey: provider.apiKey,
    apiKeyPreview: maskSecret(provider.apiKey),
    hasApiKey: Boolean(provider.apiKey),
    models: [...provider.models],
  }
}

export function findProviderByModel(store, modelId) {
  const id = String(modelId ?? "").trim()
  if (!id) return null
  return store.providers.find((p) => p.models.includes(id)) ?? null
}

const REASONING_MODEL = /deepseek|reason|thinking|abliterat|kimi-k|qwq|qwen3|glm-5/i

export function supportsReasoning(modelId) {
  return REASONING_MODEL.test(String(modelId ?? ""))
}

export function customModelEntries(store) {
  const data = []
  for (const provider of store.providers) {
    for (const id of provider.models) {
      const reasoning = REASONING_MODEL.test(id)
      data.push({
        id,
        object: "model",
        created: 0,
        owned_by: provider.name,
        name: id,
        capabilities: { tool_calling: true },
        ...(reasoning
          ? {
              reasoning: {
                supported: true,
                control: "effort",
                supported_efforts: ["low", "medium", "high", "max"],
              },
            }
          : {}),
      })
    }
  }
  return data
}

function assertUniqueModels(store, models, reservedModels, exceptId = null) {
  const reserved = new Set((Array.isArray(reservedModels) ? reservedModels : [reservedModels]).map((id) => String(id ?? "").trim()).filter(Boolean))
  const taken = new Map()
  for (const provider of store.providers) {
    if (exceptId && provider.id === exceptId) continue
    for (const id of provider.models) taken.set(id, provider.name)
  }
  for (const id of models) {
    if (reserved.has(id)) {
      throw httpError(400, `Model ID "${id}" is already used by the Openference model`)
    }
    if (taken.has(id)) {
      throw httpError(400, `Model ID "${id}" is already used by provider ${taken.get(id)}`)
    }
  }
}

export function createProvider(store, input, reservedModels) {
  const name = String(input?.name ?? "").trim()
  if (!name) throw httpError(400, "Provider name is required")
  const baseUrl = normalizeBaseUrl(input?.baseUrl)
  const models = normalizeModels(input?.models)
  const apiKey = String(input?.apiKey ?? "").trim()
  assertUniqueModels(store, models, reservedModels)
  const provider = {
    id: crypto.randomUUID(),
    name,
    baseUrl,
    apiKey,
    models,
  }
  store.providers.push(provider)
  return provider
}

export function updateProvider(store, input, reservedModels) {
  const id = String(input?.id ?? "").trim()
  const provider = store.providers.find((p) => p.id === id)
  if (!provider) throw httpError(404, "Provider not found")
  const name = input.name !== undefined ? String(input.name).trim() : provider.name
  if (!name) throw httpError(400, "Provider name is required")
  const baseUrl = input.baseUrl !== undefined ? normalizeBaseUrl(input.baseUrl) : provider.baseUrl
  const models = input.models !== undefined ? normalizeModels(input.models) : [...provider.models]
  assertUniqueModels(store, models, reservedModels, id)
  provider.name = name
  provider.baseUrl = baseUrl
  provider.models = models
  if (input.apiKey !== undefined && String(input.apiKey).trim()) {
    provider.apiKey = String(input.apiKey).trim()
  }
  return provider
}

export function deleteProvider(store, id) {
  const idx = store.providers.findIndex((p) => p.id === String(id ?? "").trim())
  if (idx < 0) throw httpError(404, "Provider not found")
  const [removed] = store.providers.splice(idx, 1)
  return removed
}
