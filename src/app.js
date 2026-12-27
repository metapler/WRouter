import crypto from "node:crypto"
import http from "node:http"
import { createAdapterRegistry } from "./adapters/registry.js"
import { handleAdmin } from "./admin/routes.js"
import { listModels, routeCompletions } from "./gateway/router.js"
import { findProviderByModel, loadProviders, supportsReasoning } from "./providers/store.js"
import { authorized } from "./server/auth.js"
import { readBody } from "./server/body.js"
import { corsHeaders } from "./server/cors.js"
import { sendJson } from "./server/http.js"
import { serveDashboard } from "./server/static-dashboard.js"
import { clipError, formatTokens, summarizeChatRequest } from "./util/chat-log.js"

export class WRouterApp {
  constructor(config, logger = null) {
    this.config = config
    this.logger = logger
    this.log = config.log
    this.registry = createAdapterRegistry(config)
    this.customProvidersFile = config.customProvidersFile
    this.customProviders = loadProviders(this.customProvidersFile)
    this.usageCache = null
    this.startedAt = Date.now()
    this.server = null
  }

  createHttpServer() {
    this.server = http.createServer((req, res) => this.handleHttp(req, res))
    return this.server
  }

  async start() {
    if (!this.server) this.createHttpServer()
    await new Promise((resolve, reject) => {
      this.server.once("error", reject)
      this.server.listen(this.config.port, this.config.host, resolve)
    })
    this.log(`[wrouter] listening on http://${this.config.host}:${this.config.port}`)
    return this
  }

  async stop() {
    if (this.server && this.server.listening) {
      await new Promise((resolve) => this.server.close(resolve))
      this.server.closeAllConnections?.()
    }
  }

  healthPayload() {
    const adapter = this.registry.defaultAdapter()
    const adapterHealth = adapter.health()
    return {
      status: "ok",
      version: "0.1.0",
      mode: "llm-proxy",
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      activeSessionId: null,
      wsClients: 0,
      kilo: {
        enabled: false,
        connected: false,
        sseState: "disabled",
        url: null,
        version: null,
      },
      pendingApprovals: 0,
      openference: {
        configured: adapterHealth.configured,
        baseUrl: adapterHealth.baseUrl,
        model: adapterHealth.model,
      },
      freecode: (() => {
        const item = this.registry.adapters.find((adapter) => adapter.id === "freecode")
        return item ? item.health() : { configured: false }
      })(),
      pascal: (() => {
        const item = this.registry.adapters.find((adapter) => adapter.id === "pascal")
        return item ? item.health() : { configured: false }
      })(),
      adapters: this.registry.adapters.map((item) => ({ id: item.id, ...item.health() })),
      customProviders: {
        count: this.customProviders.providers.length,
        models: this.customProviders.providers.reduce((n, p) => n + p.models.length, 0),
      },
    }
  }

  async handleHttp(req, res) {
    const cors = corsHeaders(req, this.config.corsOrigins)
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors)
      return res.end()
    }
    const url = new URL(req.url ?? "/", `http://${this.config.host}`)
    const started = Date.now()
    const reqId = crypto.randomUUID().slice(0, 8)
    const isChat = req.method === "POST" && (url.pathname === "/api/chat/completions" || url.pathname === "/v1/chat/completions")
    const skipAccessLog = url.pathname.startsWith("/dashboard") || url.pathname === "/api/admin/logs"
    req.reqId = reqId
    req.logger = this.logger
    res.on("finish", () => {
      if (!this.logger) return
      const ms = Date.now() - started
      const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"
      if (isChat && req.chatTrace) {
        const trace = req.chatTrace
        const tokens = formatTokens(trace.usage)
        this.logger.write(level, `chat done · ${res.statusCode} · ${ms}ms · ${trace.outcome || "done"} · bytes=${trace.bytes ?? 0} · ${tokens}`, {
          reqId,
          method: req.method,
          path: url.pathname,
          status: res.statusCode,
          ms,
          model: trace.model,
          route: trace.route,
          stream: trace.stream,
          messages: trace.messages,
          tools: trace.tools,
          reasoning: trace.reasoning,
          upstreamStatus: trace.upstreamStatus,
          bytes: trace.bytes ?? 0,
          outcome: trace.outcome || "done",
          tokenIn: trace.usage?.in,
          tokenCached: trace.usage?.cached,
          tokenOut: trace.usage?.out,
          error: trace.error,
        })
        return
      }
      if (skipAccessLog) return
      this.logger.write(level, `${req.method} ${url.pathname} -> ${res.statusCode}`, {
        reqId,
        method: req.method,
        path: url.pathname,
        status: res.statusCode,
        ms,
      })
    })
    try {
      if (url.pathname === "/" || url.pathname === "/index.html") {
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8", ...cors })
        return res.end("WRouter is running. Dashboard: /dashboard | API: /api/health")
      }
      if (url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/")) {
        return serveDashboard(req, res, url, cors)
      }
      if (!url.pathname.startsWith("/api/") && !url.pathname.startsWith("/v1/")) {
        return sendJson(res, 404, { error: "not_found", message: "Endpoint not found" }, cors)
      }
      if (!authorized(req, this.config.secretToken)) {
        res.writeHead(401, { "www-authenticate": 'Bearer realm="WRouter"', ...cors })
        return res.end(JSON.stringify({ error: "unauthorized", message: "Bearer token required" }))
      }
      if (req.method === "GET" && url.pathname === "/api/health") {
        return sendJson(res, 200, this.healthPayload(), cors)
      }
      if (req.method === "GET" && (url.pathname === "/api/models" || url.pathname === "/v1/models")) {
        return sendJson(res, 200, await listModels(this.registry, this.customProviders), cors)
      }
      if (req.method === "GET" && (url.pathname === "/api/me" || url.pathname === "/v1/me")) {
        return sendJson(res, 200, await this.registry.defaultAdapter().me(), cors)
      }
      if (url.pathname.startsWith("/api/admin/")) {
        return await handleAdmin(this, req, res, url, cors)
      }
      if (req.method === "POST" && (url.pathname === "/api/chat/completions" || url.pathname === "/v1/chat/completions")) {
        const body = await readBody(req)
        const summary = summarizeChatRequest(body)
        const custom = findProviderByModel(this.customProviders, summary.model)
        const adapter = custom ? null : (this.registry.findByModel(summary.model) ?? this.registry.defaultAdapter())
        const route = custom ? `custom:${custom.name}` : adapter?.id || "openference"
        const reasoning = summary.reasoning || (custom && supportsReasoning(summary.model) ? "medium" : "")
        req.chatTrace = {
          ...summary,
          reasoning,
          route,
          bytes: 0,
          usage: null,
          outcome: "",
        }
        this.logger?.info(
          `chat start · model=${summary.model || "-"} · route=${route} · stream=${summary.stream ? "yes" : "no"} · messages=${summary.messages} · tools=${summary.tools}${reasoning ? ` · reasoning=${reasoning}` : ""}`,
          { reqId, ...req.chatTrace },
        )
        return await routeCompletions({
          req,
          res,
          body,
          cors,
          registry: this.registry,
          customProviders: this.customProviders,
          log: this.log,
        })
      }
      return sendJson(res, 404, { error: "not_found", message: "Endpoint not found" }, cors)
    } catch (err) {
      if (req.chatTrace) {
        req.chatTrace.outcome = req.chatTrace.outcome || "error"
        req.chatTrace.error = clipError(err.message)
      }
      this.logger?.error(`${req.method} ${url.pathname} failed`, {
        reqId,
        status: err.status ?? 500,
        error: err.message,
      })
      this.log(`[http] ${req.method} ${url.pathname} ERROR: ${err.message}`)
      return sendJson(res, err.status ?? 500, { error: "bridge_error", message: err.message }, cors)
    }
  }
}
