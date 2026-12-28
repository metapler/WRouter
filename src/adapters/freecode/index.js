/**
 * Adapter freecode.sh berdasarkan HAR:
 * cookie __Secure-freecode.session_token, project + prompt tanpa query,
 * event WebSocket teks/biner. Iklan UI tidak ikut ke jalur gateway.
 */
import crypto from "node:crypto"
import { envPaths, readEnvFile, writeEnvFile } from "../../util/env.js"
import { maskSecret } from "../../server/http.js"
import { addBytes, applyUsage, chatLog, clipError } from "../../util/chat-log.js"

const STATIC_MODELS = [
  { id: "free", name: "DeepSeek 4.1 Flash 12-14" },
  { id: "muse-ember", name: "Muse Ember 1.1" },
]
const PROMPT_LIMIT = 15999
const TRUNCATION_NOTE = "[earlier context truncated]"

function messageText(content) {
  if (typeof content === "string") return content
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === "string" ? part : part?.text ?? "")).filter(Boolean).join("\n")
  }
  if (content == null) return ""
  return JSON.stringify(content)
}

function promptEntries(messages) {
  const list = Array.isArray(messages) ? messages : []
  const entries = []
  for (const message of list) {
    const role = message?.role || "user"
    const text = messageText(message?.content)
    if (!text && role !== "assistant") continue
    entries.push({ role, line: `${role}: ${text}` })
  }
  return entries
}

export function messagesToPrompt(messages) {
  const entries = promptEntries(messages)
  if (entries.length === 0) return " "
  const full = entries.map((entry) => entry.line).join("\n\n")
  if (full.length <= PROMPT_LIMIT) return full

  let lastUserIdx = -1
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].role === "user") {
      lastUserIdx = i
      break
    }
  }
  if (lastUserIdx < 0) lastUserIdx = entries.length - 1

  let lastLine = entries[lastUserIdx].line
  if (lastLine.length > PROMPT_LIMIT) return lastLine.slice(0, PROMPT_LIMIT)

  const before = []
  const after = []
  let used = lastLine.length

  for (let i = lastUserIdx + 1; i < entries.length; i++) {
    const extra = entries[i].line.length + 2
    if (used + extra > PROMPT_LIMIT) break
    after.push(entries[i].line)
    used += extra
  }

  for (let i = lastUserIdx - 1; i >= 0; i--) {
    const extra = entries[i].line.length + 2
    if (used + extra <= PROMPT_LIMIT) {
      before.unshift(entries[i].line)
      used += extra
      continue
    }
    const remain = PROMPT_LIMIT - used - 2
    if (remain >= 80) {
      before.unshift(`${entries[i].line.slice(0, remain - 1)}…`)
    }
    break
  }

  let result = [...before, lastLine, ...after].join("\n\n")
  if (before.length < lastUserIdx && result.length + TRUNCATION_NOTE.length + 2 <= PROMPT_LIMIT) {
    result = `${TRUNCATION_NOTE}\n\n${result}`
  }
  return result.length <= PROMPT_LIMIT ? result : result.slice(0, PROMPT_LIMIT)
}

function assistantText(message) {
  if (!message) return ""
  if (typeof message.text === "string" && message.text) return message.text
  if (Array.isArray(message.content)) {
    return message.content
      .filter((part) => !part?.type || part.type === "text")
      .map((part) => part?.text ?? "")
      .join("")
  }
  return ""
}

function errorDetail(value) {
  if (value == null) return ""
  if (typeof value === "string") return value.slice(0, 300)
  try {
    return JSON.stringify(value).slice(0, 300)
  } catch {
    return String(value).slice(0, 300)
  }
}

function sseChunk(res, model, delta, extra = {}, trace = null) {
  const payload = {
    id: "chatcmpl-freecode",
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, delta, finish_reason: extra.finish_reason ?? null }],
    ...(extra.usage ? { usage: extra.usage } : {}),
  }
  const line = `data: ${JSON.stringify(payload)}\n\n`
  addBytes(trace, line)
  res.write(line)
}

export function createFreecodeAdapter(config) {
  const adapter = {
    id: "freecode",
    baseUrl: String(config.freecodeBaseUrl || "https://auth.freecode.sh").replace(/\/+$/, ""),
    origin: String(config.freecodeOrigin || "https://freecode.sh").replace(/\/+$/, ""),
    sessionToken: config.freecodeSessionToken || "",
    userAgent: config.freecodeUserAgent || "Mozilla/5.0",
    defaultModel: config.freecodeDefaultModel || "muse-ember",
    log: config.log ?? (() => {}),
    models: STATIC_MODELS.map((item) => ({ ...item })),

    get ready() {
      return Boolean(this.sessionToken)
    },

    modelIds() {
      return this.models.map((item) => item.id)
    },

    ownsModel(modelId) {
      const id = String(modelId ?? "").trim()
      return this.models.some((item) => item.id === id || item.name === id)
    },

    resolveModel(modelId) {
      const id = String(modelId ?? "").trim()
      const found = this.models.find((item) => item.id === id || item.name === id)
      return found?.id || this.defaultModel
    },

    headers(extra = {}) {
      return {
        accept: "*/*",
        origin: this.origin,
        referer: `${this.origin}/`,
        "user-agent": this.userAgent,
        cookie: `__Secure-freecode.session_token=${this.sessionToken}`,
        ...extra,
      }
    },

    async _getJson(pathname) {
      const res = await fetch(`${this.baseUrl}${pathname}`, { headers: this.headers() })
      const text = await res.text()
      let json
      try { json = text ? JSON.parse(text) : null } catch { json = text }
      if (!res.ok) {
        const err = new Error(`freecode ${pathname} -> HTTP ${res.status}: ${errorDetail(json)}`)
        err.status = res.status
        throw err
      }
      return json
    },

    async _postJson(pathname, body) {
      const res = await fetch(`${this.baseUrl}${pathname}`, {
        method: "POST",
        headers: this.headers({ "content-type": "application/json" }),
        body: JSON.stringify(body),
      })
      const text = await res.text()
      let json
      try { json = text ? JSON.parse(text) : null } catch { json = text }
      if (!res.ok) {
        const err = new Error(`freecode ${pathname} -> HTTP ${res.status}: ${errorDetail(json)}`)
        err.status = res.status
        throw err
      }
      return json
    },

    async refreshModels() {
      try {
        const catalog = await this._getJson("/api/workspace/funded-models?launches=1")
        if (Array.isArray(catalog?.models) && catalog.models.length > 0) {
          this.models = catalog.models
            .filter((item) => item?.id)
            .map((item) => ({ id: String(item.id), name: String(item.label || item.id) }))
        }
        if (catalog?.defaultModel) this.defaultModel = catalog.defaultModel
      } catch (err) {
        this.log(`[freecode] funded-models failed, using static list: ${err.message}`)
      }
      return this.models
    },

    async listModels() {
      if (this.ready) await this.refreshModels()
      return {
        object: "list",
        data: this.models.map((item) => ({
          id: item.id,
          object: "model",
          created: 0,
          owned_by: "freecode",
          name: item.name,
          capabilities: { tool_calling: false },
        })),
      }
    },

    health() {
      return {
        configured: this.ready,
        baseUrl: this.baseUrl,
        model: this.defaultModel,
        models: this.modelIds(),
      }
    },

    async me() {
      const bootstrap = await this._getJson("/api/workspace/bootstrap")
      return {
        id: bootstrap?.user?.id ?? null,
        email: bootstrap?.user?.email ?? null,
        name: bootstrap?.user?.name ?? null,
        plan: bootstrap?.user?.tier ?? null,
      }
    },

    async usage() {
      return this._getJson("/api/workspace/usage?view=today")
    },

    async authStatus() {
      let valid = false
      let email = null
      let plan = null
      let error = null
      try {
        const me = await this.me()
        valid = true
        email = me.email ?? null
        plan = me.plan ?? null
      } catch (err) {
        error = err.message
      }
      const saved = readEnvFile(envPaths().OPENFERENCE_ENV_FILE)
      return {
        configured: this.ready,
        valid,
        email,
        plan,
        error,
        tokenPreview: maskSecret(saved.FREECODE_SESSION_TOKEN || this.sessionToken),
        models: this.modelIds(),
        defaultModel: this.defaultModel,
        baseUrl: this.baseUrl,
      }
    },

    async refreshAuth(body = {}) {
      const token = String(body.token ?? body.sessionToken ?? "").trim()
      if (token.length < 20) {
        const err = new Error("freecode session token is invalid (too short)")
        err.status = 400
        err.code = "bad_request"
        throw err
      }
      const candidate = createFreecodeAdapter({
        freecodeBaseUrl: this.baseUrl,
        freecodeOrigin: this.origin,
        freecodeSessionToken: token,
        freecodeUserAgent: body.userAgent !== undefined ? String(body.userAgent).trim() : this.userAgent,
        freecodeDefaultModel: this.defaultModel,
        log: this.log,
      })
      let me
      try {
        me = await candidate.me()
      } catch (err) {
        const wrapped = new Error(`freecode session rejected: ${err.message}`)
        wrapped.status = err.status ?? 401
        wrapped.code = "auth_invalid"
        throw wrapped
      }
      writeEnvFile(envPaths().OPENFERENCE_ENV_FILE, {
        FREECODE_SESSION_TOKEN: token,
        ...(body.userAgent !== undefined ? { FREECODE_USER_AGENT: String(body.userAgent).trim() } : {}),
      })
      this.sessionToken = token
      this.userAgent = candidate.userAgent
      return {
        ok: true,
        tokenPreview: maskSecret(token),
        email: me.email ?? null,
        plan: me.plan ?? null,
      }
    },

    async chatCompletions(req, res, body, cors) {
      if (!this.ready) {
        if (req.chatTrace) {
          req.chatTrace.outcome = "upstream_error"
          req.chatTrace.error = "FREECODE_SESSION_TOKEN is not set"
        }
        res.writeHead(503, { "content-type": "application/json", ...cors })
        return res.end(JSON.stringify({ error: "freecode_not_configured", message: "FREECODE_SESSION_TOKEN is not set" }))
      }
      const model = this.resolveModel(body?.model)
      const prompt = messagesToPrompt(body?.messages)
      const rawPromptLength = promptEntries(body?.messages).map((entry) => entry.line).join("\n\n").length
      const stream = body?.stream !== false
      const operationId = crypto.randomUUID()
      const projectId = crypto.randomUUID()
      const started = Date.now()
      chatLog(req, "info", `upstream start · freecode bootstrap · model=${model}`, { route: "freecode" })
      try {
        await this._getJson("/api/workspace/bootstrap")
        chatLog(req, "info", "upstream step · freecode bootstrap ok")
        await this._postJson("/api/workspace/projects", {
          readablePreviewHost: true,
          id: projectId,
          name: prompt.slice(0, 80) || "WRouter",
        })
        chatLog(req, "info", `upstream step · freecode project created · ${projectId.slice(0, 8)}`)
      } catch (err) {
        this.log(`[freecode] setup error: ${err.message}`)
        if (req.chatTrace) {
          req.chatTrace.outcome = "upstream_error"
          req.chatTrace.upstreamStatus = err.status ?? 502
          req.chatTrace.error = clipError(err.message)
        }
        chatLog(req, "error", `upstream error · ${err.status ?? 502} · freecode · ${clipError(err.message)}`, {
          status: err.status ?? 502,
          error: clipError(err.message),
        })
        res.writeHead(err.status ?? 502, { "content-type": "application/json", ...cors })
        return res.end(JSON.stringify({ error: "upstream_error", message: err.message }))
      }

      const wsUrl = `${this.baseUrl.replace(/^http/, "ws")}/api/workspace/projects/${projectId}/events?history=page&v=2`
      const collected = { text: "", reasoning: "", usage: null, done: false, error: null }
      let socket
      try {
        socket = await openFreecodeSocket(wsUrl, this.headers())
        chatLog(req, "info", `upstream response · websocket · ttfb=${Date.now() - started}ms`, {
          ttfb: Date.now() - started,
          upstreamStatus: 101,
        })
        if (req.chatTrace) req.chatTrace.upstreamStatus = 101
      } catch (err) {
        this.log(`[freecode] websocket error: ${err.message}`)
        if (req.chatTrace) {
          req.chatTrace.outcome = "upstream_error"
          req.chatTrace.error = clipError(err.message)
        }
        chatLog(req, "error", `upstream error · 502 · freecode websocket · ${clipError(err.message)}`, {
          status: 502,
          error: clipError(err.message),
        })
        res.writeHead(502, { "content-type": "application/json", ...cors })
        return res.end(JSON.stringify({ error: "upstream_error", message: err.message }))
      }

      const finishWait = waitForFreecodeTurn(socket, operationId, collected, () => {
        if (!stream || res.writableEnded) return
        if (collected._lastReasoningLen !== collected.reasoning.length) {
          const delta = collected.reasoning.slice(collected._lastReasoningLen || 0)
          collected._lastReasoningLen = collected.reasoning.length
          if (delta) sseChunk(res, model, { reasoning_content: delta }, {}, req.chatTrace)
        }
        if (collected._lastTextLen !== collected.text.length) {
          const delta = collected.text.slice(collected._lastTextLen || 0)
          collected._lastTextLen = collected.text.length
          if (delta) sseChunk(res, model, { content: delta }, {}, req.chatTrace)
        }
      })
      finishWait.catch(() => {})

      req.on("close", () => {
        try { socket.close() } catch { /* ignore */ }
      })

      if (stream) {
        res.writeHead(200, {
          "content-type": "text/event-stream",
          "cache-control": "no-cache, no-transform",
          "x-accel-buffering": "no",
          ...cors,
        })
        sseChunk(res, model, { role: "assistant" }, {}, req.chatTrace)
      }

      try {
        if (rawPromptLength > prompt.length) {
          chatLog(req, "info", `upstream step · freecode prompt truncated · ${rawPromptLength} -> ${prompt.length}`)
        }
        chatLog(req, "info", `upstream step · freecode prompt · fundedModel=${model}`)
        await this._postJson(`/api/workspace/projects/${projectId}/prompt`, {
          plugins: JSON.stringify({ enabled: [], custom: [] }),
          text: prompt,
          operationId,
          fundedModel: model,
        })
        await finishWait
      } catch (err) {
        collected.error = err.message
        this.log(`[freecode] prompt error: ${err.message}`)
        chatLog(req, "error", `upstream error · freecode prompt · ${clipError(err.message)}`, {
          error: clipError(err.message),
        })
        finishWait.cancel?.()
      } finally {
        try { socket.close() } catch { /* ignore */ }
        await finishWait.catch((waitErr) => {
          if (!collected.error && !collected.text) collected.error = waitErr.message
        })
      }

      applyUsage(req.chatTrace, collected.usage)
      chatLog(req, collected.text ? "info" : "warn", `upstream step · freecode reply · chars=${collected.text.length} · reasoning=${collected.reasoning.length} · usage=${collected.usage ? "yes" : "no"}`)

      if (collected.error && !collected.text) {
        if (req.chatTrace) {
          req.chatTrace.outcome = "upstream_error"
          req.chatTrace.error = clipError(collected.error)
        }
        if (!res.headersSent) {
          res.writeHead(502, { "content-type": "application/json", ...cors })
          return res.end(JSON.stringify({ error: "upstream_error", message: collected.error }))
        }
        sseChunk(res, model, { content: collected.error }, {}, req.chatTrace)
        addBytes(req.chatTrace, "data: [DONE]\n\n")
        res.write("data: [DONE]\n\n")
        return res.end()
      }

      if (!stream) {
        const payload = JSON.stringify({
          id: "chatcmpl-freecode",
          object: "chat.completion",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [{
            index: 0,
            message: {
              role: "assistant",
              content: collected.text,
              ...(collected.reasoning ? { reasoning_content: collected.reasoning } : {}),
            },
            finish_reason: "stop",
          }],
          usage: collected.usage ?? undefined,
        })
        addBytes(req.chatTrace, payload)
        if (req.chatTrace) req.chatTrace.outcome = "done"
        res.writeHead(200, { "content-type": "application/json", ...cors })
        return res.end(payload)
      }

      const rest = collected.text.slice(collected._lastTextLen || 0)
      if (rest) sseChunk(res, model, { content: rest }, {}, req.chatTrace)
      sseChunk(res, model, {}, { finish_reason: "stop", usage: collected.usage ?? undefined }, req.chatTrace)
      addBytes(req.chatTrace, "data: [DONE]\n\n")
      res.write("data: [DONE]\n\n")
      if (req.chatTrace) req.chatTrace.outcome = "stream finished"
      return res.end()
    },
  }
  return adapter
}

function openFreecodeSocket(url, headers) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { headers })
    socket.binaryType = "arraybuffer"
    const timer = setTimeout(() => {
      socket.close()
      reject(new Error("freecode WebSocket connection timed out"))
    }, 15_000)
    socket.addEventListener("open", () => {
      clearTimeout(timer)
      resolve(socket)
    })
    socket.addEventListener("error", () => {
      clearTimeout(timer)
      reject(new Error("freecode WebSocket failed"))
    })
  })
}

async function decodeWsData(data) {
  if (typeof data === "string") return data
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString("utf8")
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString("utf8")
  if (typeof Blob !== "undefined" && data instanceof Blob) return Buffer.from(await data.arrayBuffer()).toString("utf8")
  return String(data ?? "")
}

function waitForFreecodeTurn(socket, operationId, collected, onProgress) {
  let settleResolve = () => {}
  let settleReject = () => {}
  let settled = false
  const promise = new Promise((resolve, reject) => {
    settleResolve = resolve
    settleReject = reject
  })

  const cleanup = () => {
    clearTimeout(timer)
    socket.removeEventListener("message", onMessage)
    socket.removeEventListener("close", onClose)
    socket.removeEventListener("error", onError)
  }
  const settle = (fn, value) => {
    if (settled) return
    settled = true
    cleanup()
    fn(value)
  }

  const timer = setTimeout(() => {
    settle(settleReject, new Error("Timed out waiting for the freecode reply"))
  }, 120_000)

  const onError = () => {
    if (collected.done || collected.text) settle(settleResolve)
    else settle(settleReject, new Error("freecode WebSocket disconnected"))
  }
  const onClose = () => {
    if (collected.done || collected.text) settle(settleResolve)
    else settle(settleReject, new Error("freecode WebSocket closed before the reply finished"))
  }
  let pending = Promise.resolve()
  const finish = () => {
    pending.then(async () => {
      if (!collected.text) {
        await new Promise((resolveWait) => setTimeout(resolveWait, 800))
        await pending
      }
      if (collected.done) return
      collected.done = true
      settle(settleResolve)
    }).catch(() => {})
  }
  const onMessage = (event) => {
    pending = pending.then(() => handleMessage(event)).catch(() => {})
  }
  const handleMessage = async (event) => {
    let parsed
    try { parsed = JSON.parse(await decodeWsData(event.data)) } catch { return }
    if (collected.done) return
    if (parsed?.type === "delta" && typeof parsed.text === "string" && parsed.text) {
      collected.text += parsed.text
      onProgress()
    }
    if (parsed?.type === "messages") {
      if (typeof parsed.reasoningDelta === "string" && parsed.reasoningDelta) {
        collected.reasoning += parsed.reasoningDelta
        onProgress()
      }
      for (const message of parsed.messages || []) {
        if (message?.type === "assistant") {
          const text = assistantText(message)
          if (text) collected.text = text
          if (message.usage) {
            collected.usage = {
              prompt_tokens: message.usage.input ?? 0,
              completion_tokens: message.usage.output ?? 0,
              total_tokens: (message.usage.input ?? 0) + (message.usage.output ?? 0),
              prompt_tokens_details: { cached_tokens: message.usage.cacheRead ?? 0 },
            }
          }
          if (text) onProgress()
        }
      }
    }
    if (parsed?.type === "status") {
      const turn = parsed.status?.taskTurn
      const busy = parsed.status?.busy
      if (turn?.id === `msg_${operationId}` && turn?.outcome && busy === false) {
        finish()
      } else if (busy === false && collected.text) {
        finish()
      }
    }
  }

  socket.addEventListener("message", onMessage)
  socket.addEventListener("close", onClose)
  socket.addEventListener("error", onError)

  promise.cancel = () => {
    collected.done = true
    settle(settleResolve)
  }
  return promise
}
