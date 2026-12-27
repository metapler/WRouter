/**
 * Adapter Openference: chat.openference.com memakai token session.
 * Model yang diekspos dipaksa ke DeepSeek-V4.1-Flash-1214-Free.
 */
import { envPaths, readEnvFile, writeEnvFile } from "../../util/env.js"
import { maskSecret } from "../../server/http.js"
import { addBytes, applyUsage, chatLog, clipError, createUsageScanner, readJsonUsage } from "../../util/chat-log.js"

const STATIC_MODEL = {
  id: "DeepSeek-V4.1-Flash-1214-Free",
  object: "model",
  created: 0,
  owned_by: "openference",
  context_length: 1048576,
  max_output_tokens: 384000,
  architecture: { modality: "text+image->text", input_modalities: ["text", "image"], output_modalities: ["text"] },
  capabilities: { tool_calling: true, vision: true, attachment: true },
  reasoning: { supported: true, control: "effort", supported_efforts: ["max", "high", "low"] },
}

export function createOpenferenceAdapter(config) {
  const adapter = {
    id: "openference",
    baseUrl: String(config.openferenceBaseUrl).replace(/\/+$/, ""),
    token: config.openferenceToken,
    cfClearance: config.openferenceCfClearance,
    userAgent: config.openferenceUserAgent,
    model: config.openferenceModel,
    log: config.log ?? (() => {}),

    get ready() {
      return Boolean(this.token)
    },

    modelIds() {
      return [this.model]
    },

    ownsModel(modelId) {
      return String(modelId ?? "").trim() === this.model
    },

    headers(stream = false) {
      return {
        Authorization: `Bearer ${this.token}`,
        "content-type": "application/json",
        ...(this.cfClearance ? { cookie: `cf_clearance=${this.cfClearance}` } : {}),
        ...(this.userAgent ? { "user-agent": this.userAgent } : {}),
        ...(stream ? { accept: "text/event-stream" } : {}),
      }
    },

    async _getJson(pathname) {
      const res = await fetch(`${this.baseUrl}${pathname}`, { headers: this.headers() })
      const text = await res.text()
      let json
      try { json = text ? JSON.parse(text) : null } catch { json = text }
      if (!res.ok) {
        const err = new Error(`openference ${pathname} -> HTTP ${res.status}: ${String(json).slice(0, 300)}`)
        err.status = res.status
        throw err
      }
      return json
    },

    async me() {
      return this._getJson("/api/me")
    },

    async usage() {
      return this._getJson("/api/user/me")
    },

    async listModels() {
      let info = STATIC_MODEL
      try {
        const catalog = await this._getJson("/api/models")
        const found = (catalog?.data ?? []).find((m) => m.id === this.model)
        if (found) info = { ...STATIC_MODEL, ...found }
      } catch (err) {
        this.log(`[openference] /api/models failed, using static metadata: ${err.message}`)
      }
      return { object: "list", data: [{ ...info, id: this.model }] }
    },

    health() {
      return {
        configured: this.ready,
        baseUrl: this.baseUrl,
        model: this.model,
      }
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
        tokenPreview: maskSecret(saved.OPENFERENCE_BEARER_TOKEN || this.token),
        cfClearanceConfigured: Boolean(this.cfClearance),
        userAgentConfigured: Boolean(this.userAgent),
        baseUrl: this.baseUrl,
        model: this.model,
      }
    },

    async refreshAuth(body = {}) {
      const token = String(body.token ?? "").trim()
      if (token.length < 20) {
        const err = new Error("Session token is invalid (too short)")
        err.status = 400
        err.code = "bad_request"
        throw err
      }
      const candidate = createOpenferenceAdapter({
        openferenceBaseUrl: this.baseUrl,
        openferenceToken: token,
        openferenceCfClearance: body.cfClearance !== undefined ? String(body.cfClearance).trim() : this.cfClearance,
        openferenceUserAgent: body.userAgent !== undefined ? String(body.userAgent).trim() : this.userAgent,
        openferenceModel: this.model,
        log: this.log,
      })
      let me, usage
      try {
        me = await candidate.me()
        usage = await candidate.usage()
      } catch (err) {
        this.log(`[admin] auth refresh rejected: ${err.message}`)
        const wrapped = new Error(`New token rejected by chat.openference.com: ${err.message}`)
        wrapped.status = err.status ?? 401
        wrapped.code = "auth_invalid"
        throw wrapped
      }
      const updates = { OPENFERENCE_BEARER_TOKEN: token }
      if (body.cfClearance !== undefined) updates.OPENFERENCE_CF_CLEARANCE = String(body.cfClearance).trim()
      if (body.userAgent !== undefined) updates.OPENFERENCE_USER_AGENT = String(body.userAgent).trim()
      writeEnvFile(envPaths().OPENFERENCE_ENV_FILE, updates)
      this.token = token
      this.cfClearance = candidate.cfClearance
      this.userAgent = candidate.userAgent
      this.log(`[admin] auth updated for ${me.email ?? "account"} (${me.plan ?? "-"})`)
      return {
        ok: true,
        tokenPreview: maskSecret(token),
        email: me.email ?? null,
        plan: me.plan ?? null,
        status: usage.status ?? null,
        usage,
      }
    },

    clearCf() {
      writeEnvFile(envPaths().OPENFERENCE_ENV_FILE, { OPENFERENCE_CF_CLEARANCE: "", OPENFERENCE_USER_AGENT: "" })
      this.cfClearance = ""
      this.userAgent = ""
      return { ok: true }
    },

    keysPreview() {
      const saved = readEnvFile(envPaths().OPENFERENCE_ENV_FILE)
      return {
        openferenceTokenPreview: maskSecret(saved.OPENFERENCE_BEARER_TOKEN || this.token),
        cfClearanceConfigured: Boolean(this.cfClearance),
        userAgentConfigured: Boolean(this.userAgent),
        model: this.model,
        baseUrl: this.baseUrl,
      }
    },

    async chatCompletions(req, res, body, cors) {
      if (!this.ready) {
        if (req.chatTrace) {
          req.chatTrace.outcome = "upstream_error"
          req.chatTrace.error = "OPENFERENCE_BEARER_TOKEN is not set"
        }
        res.writeHead(503, { "content-type": "application/json", ...cors })
        return res.end(JSON.stringify({ error: "openference_not_configured", message: "OPENFERENCE_BEARER_TOKEN is not set" }))
      }
      const { mode, ackId, sessionId, taskId, ...openaiBody } = body ?? {}
      const payload = {
        ...openaiBody,
        model: this.model,
        stream: openaiBody.stream !== false,
      }
      const controller = new AbortController()
      req.on("close", () => controller.abort())
      const upstreamUrl = `${this.baseUrl}/api/chat/completions`
      const started = Date.now()
      chatLog(req, "info", `upstream start · POST ${upstreamUrl} · model=${this.model}`, {
        route: "openference",
        upstreamUrl,
      })
      let upstream
      try {
        upstream = await fetch(upstreamUrl, {
          method: "POST",
          headers: this.headers(payload.stream),
          body: JSON.stringify(payload),
          signal: controller.signal,
        })
      } catch (err) {
        if (controller.signal.aborted) {
          if (req.chatTrace) req.chatTrace.outcome = "client disconnected"
          return
        }
        this.log(`[openference] request error: ${err.message}`)
        if (req.chatTrace) {
          req.chatTrace.outcome = "upstream_error"
          req.chatTrace.error = clipError(err.message)
        }
        chatLog(req, "error", `upstream error · 502 · openference · ${clipError(err.message)}`, {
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
        chatLog(req, "error", `upstream error · ${upstream.status} · openference · ${clipError(text)}`, {
          status: upstream.status,
          error: clipError(text),
        })
        res.writeHead(upstream.status, { "content-type": contentType, ...cors })
        return res.end(text)
      }
      if (!payload.stream) {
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
        this.log(`[openference] stream error: ${err.message}`)
        if (req.chatTrace) {
          req.chatTrace.outcome = "stream dropped"
          req.chatTrace.error = clipError(err.message)
        }
        chatLog(req, "error", `upstream error · stream dropped · openference · ${clipError(err.message)}`, {
          error: clipError(err.message),
        })
      } finally {
        if (!res.writableEnded) res.end()
      }
    },
  }
  return adapter
}
