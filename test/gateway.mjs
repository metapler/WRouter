/** Tes gateway: auth, katalog, streaming, error, dan fallback adapter. */
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { createBridge } from "../src/index.js"

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`)
  if (!cond) process.exitCode = 1
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wrouter-gw-"))
const providersFile = path.join(tmpDir, "custom-providers.json")
fs.writeFileSync(providersFile, JSON.stringify({ providers: [] }))
process.env.CUSTOM_PROVIDERS_FILE = providersFile

let lastUpstream = null
const fakeOpenference = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1")
  const json = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" })
    res.end(JSON.stringify(body))
  }
  if (req.headers.authorization !== "Bearer openference-session-test") return json(401, { error: "unauthorized" })
  if (url.pathname === "/api/me") return json(200, { id: 29653, email: "test@local", plan: "Promo" })
  if (url.pathname === "/api/models") {
    return json(200, { object: "list", data: [{ id: "DeepSeek-V4.1-Flash-1214-Free", context_length: 1048576 }] })
  }
  if (url.pathname === "/api/chat/completions" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastUpstream = { body: JSON.parse(raw), headers: req.headers }
    if (lastUpstream.body.messages?.[0]?.content === "force-error") {
      return json(502, { error: "upstream_failed" })
    }
    res.writeHead(200, { "content-type": "text/event-stream" })
    const chunk = (delta, extra = {}) => res.write(`data: ${JSON.stringify({
      id: "chatcmpl-test", object: "chat.completion.chunk", created: 1,
      model: lastUpstream.body.model,
      choices: [{ index: 0, delta, flag: 0, logprobs: null }], ...extra,
    })}\n\n`)
    chunk({ content: null, role: "assistant", reasoning_content: "Berpikir..." })
    chunk({ content: "Halo dari Openference" })
    chunk({ tool_calls: [{ index: 0, id: "call_abc", type: "function", function: { name: "bash", arguments: "{\"command\":\"echo hi\"}" } }] })
    chunk({}, {
      choices: [{ index: 0, delta: {}, finish_reason: "tool_calls", flag: 0, logprobs: null }],
      usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20, prompt_tokens_details: { cached_tokens: 4 } },
    })
    res.end("data: [DONE]\n\n")
    return
  }
  return json(404, { error: "not_found" })
})

await new Promise((resolve) => fakeOpenference.listen(0, "127.0.0.1", resolve))

const bridge = await createBridge({
  port: 0,
  secretToken: "gateway-token",
  openferenceBaseUrl: `http://127.0.0.1:${fakeOpenference.address().port}`,
  openferenceToken: "openference-session-test",
  freecodeSessionToken: "",
  customProvidersFile: providersFile,
  log: () => {},
})
const base = `http://127.0.0.1:${bridge.server.address().port}`
const hdr = { Authorization: "Bearer gateway-token", "content-type": "application/json" }

try {
  let r = await fetch(`${base}/`)
  assert(r.status === 200 && (await r.text()).includes("WRouter is running"), "GET / -> WRouter is running")

  r = await fetch(`${base}/health`)
  assert(r.status === 200 && (await r.json()).status === "ok", "GET /health tanpa token -> ok")

  r = await fetch(`${base}/api/health`)
  assert(r.status === 401, "tanpa token -> 401")

  r = await fetch(`${base}/api/health`, { headers: hdr })
  const health = await r.json()
  assert(r.status === 200 && health.status === "ok" && health.mode === "llm-proxy", "GET /api/health -> llm-proxy")
  assert(health.openference?.configured === true, "health menampilkan adapter Openference")

  r = await fetch(`${base}/v1/models`, { headers: hdr })
  const catalog = await r.json()
  assert(r.status === 200 && catalog.data?.[0]?.id === "DeepSeek-V4.1-Flash-1214-Free", "GET /v1/models -> model Openference")

  r = await fetch(`${base}/api/me`, { headers: hdr })
  assert(r.status === 200 && (await r.json()).id === 29653, "GET /api/me -> profil Openference")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "any-model-requested-by-kilo",
      messages: [{ role: "user", content: "katakan halo" }],
      tools: [{ type: "function", function: { name: "bash", parameters: { type: "object" } } }],
      tool_choice: "auto",
      stream: true,
    }),
  })
  const sseText = await r.text()
  assert(
    r.status === 200 && r.headers.get("content-type")?.includes("text/event-stream") &&
    sseText.includes('"reasoning_content"') && sseText.includes("Halo dari Openference") &&
    sseText.includes('"tool_calls"') && sseText.includes("data: [DONE]"),
    "POST /v1/chat/completions -> SSE content + reasoning + tool_calls + [DONE]",
  )
  assert(
    lastUpstream.body.model === "DeepSeek-V4.1-Flash-1214-Free" &&
    lastUpstream.body.tools?.length === 1 &&
    lastUpstream.headers.authorization === "Bearer openference-session-test",
    "Adapter Openference memaksa model default dan meneruskan tools",
  )

  r = await fetch(`${base}/api/admin/logs`, { headers: hdr })
  const logs = await r.json()
  const start = (logs.entries ?? []).find((entry) => String(entry.message).startsWith("chat start"))
  const done = (logs.entries ?? []).find((entry) => String(entry.message).startsWith("chat done") && entry.status === 200)
  assert(start?.route === "openference" && start?.messages === 1 && start?.tools === 1, "log chat start memuat rute dan ringkasan request")
  assert(done?.tokenIn === 12 && done?.tokenCached === 4 && done?.tokenOut === 8, "log chat done memuat token in/cached/out")
  assert(!JSON.stringify(logs).includes("openference-session-test") && !JSON.stringify(logs).includes("gateway-token"), "log completion tidak membocorkan token")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "DeepSeek-V4.1-Flash-1214-Free", messages: [{ role: "user", content: "force-error" }], stream: true }),
  })
  assert(r.status === 502, "error upstream diteruskan sebagai 502")

  r = await fetch(`${base}/api/chat/send`, {
    method: "POST", headers: hdr, body: JSON.stringify({ prompt: "halo", mode: "new" }),
  })
  assert(r.status === 404, "mode kontrol Web->Kilo dihapus")

  r = await fetch(`${base}/api/health`, { headers: { ...hdr, Origin: "http://localhost:4567" } })
  assert(r.status === 200 && r.headers.get("access-control-allow-origin") === "http://localhost:4567", "CORS localhost di-echo")
  r = await fetch(`${base}/v1/models`, {
    method: "OPTIONS",
    headers: {
      Origin: "vscode-webview://local-test",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "authorization",
      "Access-Control-Request-Private-Network": "true",
    },
  })
  assert(
    r.status === 204 &&
    r.headers.get("access-control-allow-origin") === "vscode-webview://local-test" &&
    r.headers.get("access-control-allow-private-network") === "true",
    "CORS preflight VS Code webview + Private Network Access",
  )

  try {
    r = await fetch(`${base}/v1/chat/completions`, {
      method: "POST", headers: hdr,
      body: JSON.stringify({
        model: "DeepSeek-V4.1-Flash-1214-Free",
        messages: [{ role: "user", content: "x".repeat(33 * 1024 * 1024) }],
        stream: false,
      }),
    })
    const tooLarge = await r.text()
    assert(r.status === 413 && tooLarge.includes("Body too large"), "body over 32 MB -> 413")
  } catch (err) {
    assert(false, `body besar tidak boleh memutus socket (${err.cause?.code || err.message})`)
  }
} finally {
  await bridge.stop()
  await new Promise((resolve) => fakeOpenference.close(resolve))
  fs.rmSync(tmpDir, { recursive: true, force: true })
}
