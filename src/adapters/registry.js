import { assertAdapter } from "./contract.js"
import { createFreecodeAdapter } from "./freecode/index.js"
import { createOpenferenceAdapter } from "./openference/index.js"
import { createPascalAdapter } from "./pascal/index.js"

/**
 * Daftarkan adapter di sini. Menambah sumber baru cukup membuat modul
 * adapter lalu menambahkannya ke daftar ini.
 */
export function createAdapterRegistry(config) {
  const adapters = [
    createOpenferenceAdapter(config),
    createFreecodeAdapter(config),
    createPascalAdapter(config),
  ].map(assertAdapter)

  return {
    adapters,
    defaultAdapter() {
      return adapters[0]
    },
    findByModel(modelId) {
      const id = String(modelId ?? "").trim()
      if (!id) return null
      return adapters.find((adapter) => adapter.ownsModel?.(id)) ?? null
    },
    reservedModelIds() {
      return adapters.flatMap((adapter) => {
        if (typeof adapter.modelIds === "function") return adapter.modelIds()
        const model = adapter.health?.().model
        return model ? [model] : []
      })
    },
    async listModels() {
      const data = []
      for (const adapter of adapters) {
        const catalog = await adapter.listModels()
        data.push(...(catalog.data ?? []))
      }
      return data
    },
  }
}
