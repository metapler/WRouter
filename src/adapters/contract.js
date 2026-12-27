/**
 * Kontrak adapter sumber chatbot.
 *
 * Wajib:
 * - id
 * - listModels()
 * - chatCompletions(req, res, body, cors)
 * - health()
 *
 * Opsional:
 * - ownsModel(modelId)
 * - me()
 * - usage()
 * - authStatus()
 * - refreshAuth(input)
 * - clearCf()
 *
 * Setiap adapter mengatur sendiri endpoint, autentikasi, header, payload,
 * parsing, streaming, dan error. Respons ke client harus memakai format
 * standar gateway: katalog OpenAI `/v1/models` dan chat completions
 * JSON atau SSE.
 */
export function assertAdapter(adapter) {
  if (!adapter || typeof adapter !== "object") throw new Error("Invalid adapter")
  if (!adapter.id) throw new Error("Adapter must have an id")
  for (const method of ["listModels", "chatCompletions", "health"]) {
    if (typeof adapter[method] !== "function") {
      throw new Error(`Adapter ${adapter.id} must implement ${method}()`)
    }
  }
  return adapter
}
