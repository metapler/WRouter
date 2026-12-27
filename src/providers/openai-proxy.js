/**
 * Proxy OpenAI-compatible untuk custom provider: meneruskan chat completions
 * ke `{baseUrl}/chat/completions` dengan Bearer API key milik provider.
 */
import { addBytes, applyUsage, chatLog, clipError, createUsageScanner, readJsonUsage } from "../util/chat-log.js"

const SCHEMA_MAP_KEYS = new Set(["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"])

function stripPatternKeywords(node) {
  if (!node || typeof node !== "object") return node
  if (Array.isArray(node)) return node.map(stripPatternKeywords)
  const out = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === "pattern") continue
    if (SCHEMA_MAP_KEYS.has(key) && value && typeof value === "object" && !Array.isArray(value)) {
      const mapped = {}
      for (const [name, schema] of Object.entries(value)) mapped[name] = stripPatternKeywords(schema)
      out[key] = mapped
      continue
    }
    out[key] = stripPatternKeywords(value)
  }
  return out
}

function normalizeReasoning(body, defaultEffort = "") {
  if (!body || typeof body !== "object") return body
  if (typeof body.reasoning_effort === "string" && body.reasoning_effort.trim()) return body
  const reasoning = body.reasoning
  const effort =
    (typeof reasoning === "string" && reasoning) ||
    (reasoning && typeof reasoning === "object" && (reasoning.effort || reasoning.reasoningEffort)) ||
    defaultEffort
  if (!effort) return body
  const { reasoning: _ignored, ...rest } = body
  return { ...rest, reasoning_effort: String(effort) }
}

function sanitizeTools(tools) {
  return tools.map((tool) => {
    if (!tool || typeof tool !== "object") return tool
    const next = { ...tool }
    if (next.function && typeof next.function === "object") {
      next.function = {
        ...next.function,
        ...(next.function.parameters ? { parameters: stripPatternKeywords(next.function.parameters) } : {}),
      }
    }
    if (next.parameters) next.parameters = stripPatternKeywords(next.parameters)
    return next
  })
}

export async function forwardOpenAICompletions({
  req,
  res,
  body,
  cors,
  baseUrl,
  apiKey = "",
  model,
  log = () => {},
  label = "custom",
  defaultEffort = "",
}) {
  const { mode, ackId, sessionId, taskId, ...openaiBody } = body ?? {}
  const normalized = normalizeReasoning(openaiBody, defaultEffort)
  const payload = {
    ...normalized,
    model,
    ...(Array.isArray(normalized.tools) ? { tools: sanitizeTools(normalized.tools) } : {}),
  }
  const stream = payload.stream === true
  const headers = {
    "content-type": "application/json",
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...(stream ? { accept: "text/event-stream" } : {}),
  }
  const upstreamUrl = `${String(baseUrl).replace(/\/+$/, "")}/chat/completions`
  const controller = new AbortController()
  req.on("close", () => controller.abort())
  const started = Date.now()
  chatLog(req, "info", `upstream start · POST ${upstreamUrl} · model=${model}`, {
    route: `custom:${label}`,
    upstreamUrl,
  })
  let upstream
  try {
    upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
  } catch (err) {
    if (controller.signal.aborted) {
      if (req.chatTrace) req.chatTrace.outcome = "client disconnected"
      return
    }
    log(`[${label}] request error: ${err.message}`)
    if (req.chatTrace) {
      req.chatTrace.outcome = "upstream_error"
      req.chatTrace.error = clipError(err.message)
    }
    chatLog(req, "error", `upstream error · 502 · provider ${label} · ${clipError(err.message)}`, {
      status: 502,
      error: clipError(err.message),
    })
    res.writeHead(502, { "content-type": "application/json", ...cors })
    return res.end(JSON.stringify({ error: "upstream_error", message: err.message }))
  }
  const ttfb = Date.now() - started
  const contentType = upstream.headers.get("content-type") ?? "application/json"
  if (req.chatTrace) req.chatTrace.upstreamStatus = upstream.status
  chatLog(req, upstream.ok ? "info" : "warn", `upstream response · ${upstream.status} · ${contentType} · ttfb=${ttfb}ms`, {
    upstreamStatus: upstream.status,
    ttfb,
    contentType,
  })
  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text()
    addBytes(req.chatTrace, text)
    if (req.chatTrace) {
      req.chatTrace.outcome = "upstream_error"
      req.chatTrace.error = clipError(text)
    }
    chatLog(req, "error", `upstream error · ${upstream.status} · provider ${label} · ${clipError(text)}`, {
      status: upstream.status,
      error: clipError(text),
    })
    res.writeHead(upstream.status, { "content-type": contentType, ...cors })
    return res.end(text)
  }
  if (!stream) {
    const text = await upstream.text()
    addBytes(req.chatTrace, text)
    applyUsage(req.chatTrace, readJsonUsage(text))
    if (req.chatTrace) req.chatTrace.outcome = "done"
    res.writeHead(200, { "content-type": contentType, ...cors })
    return res.end(text)
  }
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache, no-transform",
    "x-accel-buffering": "no",
    ...cors,
  })
  const scanner = createUsageScanner()
  try {
    for await (const chunk of upstream.body) {
      if (res.destroyed || controller.signal.aborted) break
      scanner.push(chunk)
      addBytes(req.chatTrace, chunk)
      res.write(chunk)
    }
    applyUsage(req.chatTrace, scanner.usage())
    if (req.chatTrace) {
      req.chatTrace.outcome = controller.signal.aborted || res.destroyed ? "client disconnected" : "stream finished"
    }
  } catch (err) {
    log(`[${label}] stream error: ${err.message}`)
    if (req.chatTrace) {
      req.chatTrace.outcome = "stream dropped"
      req.chatTrace.error = clipError(err.message)
    }
    chatLog(req, "error", `upstream error · stream dropped · provider ${label} · ${clipError(err.message)}`, {
      error: clipError(err.message),
    })
  } finally {
    if (!res.writableEnded) res.end()
  }
}
