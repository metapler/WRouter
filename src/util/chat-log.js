export function summarizeChatRequest(body = {}) {
  const reasoning = body.reasoning
  const effort =
    (typeof body.reasoning_effort === "string" && body.reasoning_effort.trim()) ||
    (typeof reasoning === "string" && reasoning) ||
    (reasoning && typeof reasoning === "object" && (reasoning.effort || reasoning.reasoningEffort)) ||
    ""
  return {
    model: String(body.model ?? "").trim(),
    stream: body.stream !== false,
    messages: Array.isArray(body.messages) ? body.messages.length : 0,
    tools: Array.isArray(body.tools) ? body.tools.length : 0,
    reasoning: effort ? String(effort) : "",
  }
}

export function extractUsage(usage) {
  if (!usage || typeof usage !== "object") return null
  const inn = usage.prompt_tokens ?? usage.input_tokens ?? usage.input
  const out = usage.completion_tokens ?? usage.output_tokens ?? usage.output
  const cached =
    usage.prompt_tokens_details?.cached_tokens ??
    usage.cache_read_input_tokens ??
    usage.cached_tokens ??
    usage.cacheRead ??
    usage.cache_read
  if (inn == null && out == null && cached == null) return null
  return {
    in: Number(inn ?? 0),
    cached: Number(cached ?? 0),
    out: Number(out ?? 0),
  }
}

export function formatTokens(usage) {
  const parsed = usage && typeof usage === "object" && ("in" in usage || "out" in usage) && usage.prompt_tokens == null && usage.input == null
    ? { in: Number(usage.in ?? 0), cached: Number(usage.cached ?? 0), out: Number(usage.out ?? 0) }
    : extractUsage(usage)
  if (!parsed) return "tokens=n/a"
  return `in=${parsed.in} · cached=${parsed.cached} · out=${parsed.out}`
}

export function applyUsage(trace, usage) {
  if (!trace) return
  const parsed = extractUsage(usage) ?? (usage && typeof usage === "object" && ("in" in usage || "out" in usage) ? {
    in: Number(usage.in ?? 0),
    cached: Number(usage.cached ?? 0),
    out: Number(usage.out ?? 0),
  } : null)
  if (parsed) trace.usage = parsed
}

export function addBytes(trace, chunk) {
  if (!trace) return
  const size = Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk ?? ""))
  trace.bytes = (trace.bytes ?? 0) + size
}

export function createUsageScanner() {
  let buffer = ""
  let usage = null
  return {
    push(chunk) {
      buffer += Buffer.from(chunk).toString("utf8").replace(/\r\n/g, "\n")
      let sep
      while ((sep = buffer.indexOf("\n\n")) !== -1) {
        const block = buffer.slice(0, sep)
        buffer = buffer.slice(sep + 2)
        for (const line of block.split("\n")) {
          if (!line.startsWith("data:")) continue
          const data = line.slice(5).trim()
          if (!data || data === "[DONE]") continue
          try {
            const json = JSON.parse(data)
            if (json?.usage) usage = json.usage
          } catch {
            // Chunk SSE bisa terpotong; abaikan sampai event utuh.
          }
        }
      }
    },
    usage() {
      return usage
    },
  }
}

export function readJsonUsage(text) {
  try {
    const json = JSON.parse(text)
    return json?.usage ?? null
  } catch {
    return null
  }
}

export function clipError(text, max = 200) {
  return String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max)
}

export function chatLog(req, level, message, meta = {}) {
  const logger = req?.logger
  if (!logger) return
  logger.write(level, message, {
    reqId: req.reqId,
    ...(req.chatTrace ?? {}),
    ...meta,
  })
}
