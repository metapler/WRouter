import crypto from "node:crypto"
import { envPaths, writeEnvFile } from "../util/env.js"
import { sendJson, maskSecret } from "../server/http.js"
import { readBody } from "../server/body.js"
import {
  createProvider,
  deleteProvider,
  publicProvider,
  saveProviders,
  updateProvider,
} from "../providers/store.js"

export async function handleAdmin(app, req, res, url, cors) {
  const adapter = app.registry.defaultAdapter()
  if (req.method === "GET" && url.pathname === "/api/admin/usage") {
    const force = url.searchParams.get("refresh") === "1"
    if (!force && app.usageCache && Date.now() - app.usageCache.at < 30_000) {
      return sendJson(res, 200, app.usageCache.data, cors)
    }
    try {
      const data = await adapter.usage()
      app.usageCache = { at: Date.now(), data }
      return sendJson(res, 200, data, cors)
    } catch (err) {
      return sendJson(res, err.status ?? 502, {
        error: "upstream_error",
        message: err.message,
      }, cors)
    }
  }
  if (req.method === "GET" && url.pathname === "/api/admin/auth") {
    return sendJson(res, 200, await adapter.authStatus(), cors)
  }
  if (req.method === "POST" && url.pathname === "/api/admin/auth/refresh") {
    const body = await readBody(req)
    try {
      const result = await adapter.refreshAuth(body)
      app.usageCache = { at: Date.now(), data: result.usage }
      return sendJson(res, 200, result, cors)
    } catch (err) {
      return sendJson(res, err.status ?? 401, {
        error: err.code ?? "auth_invalid",
        message: err.message,
      }, cors)
    }
  }
  if (req.method === "POST" && url.pathname === "/api/admin/auth/clear-cf") {
    adapter.clearCf()
    app.usageCache = null
    return sendJson(res, 200, { ok: true }, cors)
  }
  if (req.method === "GET" && url.pathname === "/api/admin/keys") {
    return sendJson(res, 200, {
      bridgeTokenPreview: maskSecret(app.config.secretToken),
      ...adapter.keysPreview(),
    }, cors)
  }
  if (req.method === "POST" && url.pathname === "/api/admin/keys/bridge") {
    const body = await readBody(req)
    const requested = String(body.token ?? "").trim()
    const raw = requested.startsWith("wrouter-") ? requested.slice("wrouter-".length) : requested
    const token = raw ? `wrouter-${raw}` : `wrouter-${crypto.randomBytes(24).toString("hex")}`
    if (token.length < 12) {
      return sendJson(res, 400, { error: "bad_request", message: "API key must be at least 12 characters" }, cors)
    }
    const envFile = envPaths().WROUTER_ENV_FILE
    writeEnvFile(envFile, { WROUTER_TOKEN: token, KILO_WEB_BRIDGE_TOKEN: token })
    app.config.secretToken = token
    app.log(`[admin] WRouter API key rotated (${maskSecret(token)})`)
    return sendJson(res, 200, {
      ok: true,
      token,
      note: "Update the API key field on the Kilo Code custom provider with this token.",
    }, cors)
  }
  const freecode = app.registry.adapters.find((item) => item.id === "freecode")
  if (freecode && req.method === "GET" && url.pathname === "/api/admin/freecode/auth") {
    return sendJson(res, 200, await freecode.authStatus(), cors)
  }
  if (freecode && req.method === "POST" && url.pathname === "/api/admin/freecode/auth/refresh") {
    const body = await readBody(req)
    try {
      return sendJson(res, 200, await freecode.refreshAuth(body), cors)
    } catch (err) {
      return sendJson(res, err.status ?? 401, {
        error: err.code ?? "auth_invalid",
        message: err.message,
      }, cors)
    }
  }
  const pascal = app.registry.adapters.find((item) => item.id === "pascal")
  if (pascal && req.method === "GET" && url.pathname === "/api/admin/pascal/auth") {
    return sendJson(res, 200, await pascal.authStatus(), cors)
  }
  if (pascal && req.method === "POST" && url.pathname === "/api/admin/pascal/auth/refresh") {
    const body = await readBody(req)
    try {
      return sendJson(res, 200, await pascal.refreshAuth(body), cors)
    } catch (err) {
      return sendJson(res, err.status ?? 401, {
        error: err.code ?? "auth_invalid",
        message: err.message,
      }, cors)
    }
  }
  if (req.method === "GET" && url.pathname === "/api/admin/logs") {
    const logs = app.logger?.list({
      level: url.searchParams.get("level") || "",
      q: url.searchParams.get("q") || "",
      limit: url.searchParams.get("limit") || 300,
      after: url.searchParams.get("after") || 0,
    }) ?? { total: 0, entries: [] }
    return sendJson(res, 200, logs, cors)
  }
  if (req.method === "POST" && url.pathname === "/api/admin/logs/clear") {
    app.logger?.clear()
    app.logger?.info("logs cleared from dashboard")
    return sendJson(res, 200, { ok: true }, cors)
  }
  if (req.method === "GET" && url.pathname === "/api/admin/providers") {
    return sendJson(res, 200, {
      providers: app.customProviders.providers.map(publicProvider),
    }, cors)
  }
  const reserved = app.registry.reservedModelIds()
  if (req.method === "POST" && url.pathname === "/api/admin/providers") {
    const body = await readBody(req)
    try {
      const provider = createProvider(app.customProviders, body, reserved)
      saveProviders(app.customProviders, app.customProvidersFile)
      app.log(`[admin] custom provider added: ${provider.name} (${provider.models.join(", ")})`)
      return sendJson(res, 200, { ok: true, provider: publicProvider(provider) }, cors)
    } catch (err) {
      return sendJson(res, err.status ?? 400, { error: "bad_request", message: err.message }, cors)
    }
  }
  if (req.method === "POST" && url.pathname === "/api/admin/providers/update") {
    const body = await readBody(req)
    try {
      const provider = updateProvider(app.customProviders, body, reserved)
      saveProviders(app.customProviders, app.customProvidersFile)
      app.log(`[admin] custom provider updated: ${provider.name}`)
      return sendJson(res, 200, { ok: true, provider: publicProvider(provider) }, cors)
    } catch (err) {
      return sendJson(res, err.status ?? 400, { error: err.status === 404 ? "not_found" : "bad_request", message: err.message }, cors)
    }
  }
  if (req.method === "POST" && url.pathname === "/api/admin/providers/delete") {
    const body = await readBody(req)
    try {
      const removed = deleteProvider(app.customProviders, body.id)
      saveProviders(app.customProviders, app.customProvidersFile)
      app.log(`[admin] custom provider deleted: ${removed.name}`)
      return sendJson(res, 200, { ok: true, id: removed.id }, cors)
    } catch (err) {
      return sendJson(res, err.status ?? 400, { error: err.status === 404 ? "not_found" : "bad_request", message: err.message }, cors)
    }
  }
  return sendJson(res, 404, { error: "not_found", message: "Admin endpoint not found" }, cors)
}
