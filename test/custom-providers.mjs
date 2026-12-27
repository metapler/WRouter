/** Tes custom provider: CRUD admin, katalog gabungan, dan routing completions. */
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { createBridge } from "../src/index.js"

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`)
  if (!cond) process.exitCode = 1
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wrouter-custom-"))
const providersFile = path.join(tmpDir, "custom-providers.json")
fs.writeFileSync(providersFile, JSON.stringify({ providers: [] }))
process.env.CUSTOM_PROVIDERS_FILE = providersFile

let lastOpenference = null
const fakeOpenference = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1")
  const json = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" })
    res.end(JSON.stringify(body))
  }
  if (req.headers.authorization !== "Bearer openference-session-test") return json(401, { error: "unauthorized" })
  if (url.pathname === "/api/models") {
    return json(200, { object: "list", data: [{ id: "DeepSeek-V4.1-Flash-1214-Free" }] })
  }
  if (url.pathname === "/api/chat/completions" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastOpenference = { body: JSON.parse(raw), headers: req.headers }
    res.writeHead(200, { "content-type": "text/event-stream" })
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "dari-openference" } }] })}\n\n`)
    res.end("data: [DONE]\n\n")
    return
  }
  return json(404, { error: "not_found" })
})

let lastCustom = null
const fakeCustom = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1")
  const json = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" })
    res.end(JSON.stringify(body))
  }
  if (url.pathname === "/v1/chat/completions" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastCustom = { body: JSON.parse(raw), headers: req.headers }
    if (req.headers.authorization && req.headers.authorization !== "Bearer custom-secret-key") {
      return json(401, { error: "unauthorized" })
    }
    res.writeHead(200, { "content-type": "text/event-stream" })
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "dari-custom" } }] })}\n\n`)
    res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 9, completion_tokens: 3, prompt_tokens_details: { cached_tokens: 2 } } })}\n\n`)
    res.end("data: [DONE]\n\n")
    return
  }
  return json(404, { error: "not_found" })
})

await Promise.all([
  new Promise((resolve) => fakeOpenference.listen(0, "127.0.0.1", resolve)),
  new Promise((resolve) => fakeCustom.listen(0, "127.0.0.1", resolve)),
])

const customBase = `http://127.0.0.1:${fakeCustom.address().port}/v1`
const bridge = await createBridge({
  port: 0,
  secretToken: "custom-proto-token",
  openferenceBaseUrl: `http://127.0.0.1:${fakeOpenference.address().port}`,
  openferenceToken: "openference-session-test",
  freecodeSessionToken: "",
  pascalCookie: "",
  pascalProjectId: "",
  customProvidersFile: providersFile,
  log: () => {},
})
const base = `http://127.0.0.1:${bridge.server.address().port}`
const hdr = { Authorization: "Bearer custom-proto-token", "content-type": "application/json" }

try {
  let r = await fetch(`${base}/api/admin/providers`)
  assert(r.status === 401, "admin providers tanpa token -> 401")

  r = await fetch(`${base}/api/admin/providers`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ name: "", baseUrl: customBase, apiKey: "custom-secret-key", models: ["local-alpha"] }),
  })
  assert(r.status === 400, "nama kosong ditolak")

  r = await fetch(`${base}/api/admin/providers`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      name: "LocalLLM",
      baseUrl: customBase + "/",
      apiKey: "custom-secret-key",
      models: ["local-alpha", "local-beta"],
    }),
  })
  const created = await r.json()
  assert(r.status === 200 && created.ok && created.provider?.models?.length === 2, "POST /api/admin/providers menambah 2 model")
  assert(created.provider.apiKey === "custom-secret-key" && created.provider.apiKeyPreview.includes("…"), "API key provider dikembalikan ke dashboard admin")
  assert(created.provider.baseUrl === customBase, "base URL dinormalisasi tanpa slash akhir")

  r = await fetch(`${base}/api/admin/providers`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ name: "Dup", baseUrl: customBase, models: ["local-alpha"] }),
  })
  assert(r.status === 400, "Model ID duplikat ditolak")

  r = await fetch(`${base}/api/admin/providers`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ name: "Clash", baseUrl: customBase, models: ["DeepSeek-V4.1-Flash-1214-Free"] }),
  })
  assert(r.status === 400, "Model ID Openference ditolak")

  r = await fetch(`${base}/v1/models`, { headers: hdr })
  const catalog = await r.json()
  const ids = (catalog.data ?? []).map((m) => m.id)
  assert(r.status === 200 && ids.includes("DeepSeek-V4.1-Flash-1214-Free") && ids.includes("local-alpha") && ids.includes("local-beta"), "GET /v1/models menggabungkan Openference + custom")
  assert(catalog.data.find((m) => m.id === "local-alpha")?.owned_by === "LocalLLM", "owned_by model custom = nama provider")
  assert(catalog.data.find((m) => m.id === "local-alpha")?.reasoning == null, "model custom biasa tidak mengklaim reasoning")

  r = await fetch(`${base}/api/health`, { headers: hdr })
  const health = await r.json()
  assert(health.customProviders?.count === 1 && health.customProviders?.models === 2, "health menampilkan jumlah provider/model custom")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "local-beta",
      messages: [{ role: "user", content: "halo" }],
      tools: [{
        type: "function",
        function: {
          name: "glob",
          parameters: {
            type: "object",
            properties: {
              pattern: { type: "string", pattern: "^\\S+$" },
              path: { type: "string" },
            },
            required: ["pattern"],
          },
        },
      }],
      stream: true,
    }),
  })
  const customSse = await r.text()
  assert(r.status === 200 && customSse.includes("dari-custom"), "completions model custom -> upstream custom")
  assert(lastCustom?.body?.model === "local-beta" && lastCustom?.body?.tools?.length === 1, "proxy custom meneruskan Model ID + tools")
  const globSchema = lastCustom?.body?.tools?.[0]?.function?.parameters
  assert(globSchema?.properties?.pattern?.type === "string", "sanitizer mempertahankan properti pattern pada tool glob")
  assert(globSchema?.properties?.pattern?.pattern == null, "sanitizer tetap membuang keyword regex pattern")
  assert(globSchema?.required?.includes("pattern"), "required pattern tetap ada setelah sanitasi")
  assert(lastCustom?.body?.reasoning_effort == null, "model custom biasa tidak dipaksa reasoning_effort")
  assert(lastCustom?.headers?.authorization === "Bearer custom-secret-key", "proxy custom memakai Bearer API key provider")
  assert(lastOpenference === null, "model custom tidak dikirim ke Openference")
  r = await fetch(`${base}/api/admin/logs`, { headers: hdr })
  const customLogs = await r.json()
  const customDone = (customLogs.entries ?? []).find((entry) => String(entry.message).startsWith("chat done") && entry.route?.startsWith("custom:"))
  assert(customDone?.tokenIn === 9 && customDone?.tokenCached === 2 && customDone?.tokenOut === 3, "log custom memuat token in/cached/out")
  assert(!JSON.stringify(customLogs).includes("custom-secret-key"), "log custom tidak membocorkan API key provider")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "local-beta",
      messages: [{ role: "user", content: "halo" }],
      reasoning: { effort: "max" },
      stream: true,
    }),
  })
  await r.text()
  assert(lastCustom?.body?.reasoning_effort === "max" && lastCustom?.body?.reasoning == null, "proxy custom memetakan reasoning.effort ke reasoning_effort")

  r = await fetch(`${base}/api/admin/providers/update`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ id: created.provider.id, models: ["local-beta", "deepseek-v4.1-flash-abliterated"] }),
  })
  assert(r.status === 200, "model reasoning bisa ditambahkan ke provider custom")
  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "deepseek-v4.1-flash-abliterated",
      messages: [{ role: "user", content: "halo" }],
      stream: true,
    }),
  })
  await r.text()
  assert(lastCustom?.body?.reasoning_effort === "medium", "model reasoning tanpa effort memakai default medium")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "any-model-requested-by-kilo", messages: [{ role: "user", content: "halo" }], stream: true }),
  })
  const ofSse = await r.text()
  assert(r.status === 200 && ofSse.includes("dari-openference"), "model tidak dikenal tetap ke Openference")
  assert(lastOpenference?.body?.model === "DeepSeek-V4.1-Flash-1214-Free", "Openference tetap memaksa model default")

  r = await fetch(`${base}/api/admin/providers/update`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ id: created.provider.id, name: "LocalLLM-2", models: ["local-beta"] }),
  })
  const updated = await r.json()
  assert(r.status === 200 && updated.provider?.name === "LocalLLM-2" && updated.provider.models.join() === "local-beta", "update tanpa API key mempertahankan provider")

  lastCustom = null
  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "local-beta", messages: [{ role: "user", content: "lagi" }], stream: true }),
  })
  await r.text()
  assert(lastCustom?.headers?.authorization === "Bearer custom-secret-key", "update tanpa API key mempertahankan key lama")

  r = await fetch(`${base}/api/admin/providers`, { headers: hdr })
  const listed = await r.json()
  assert(listed.providers?.length === 1 && listed.providers[0].apiKey === "custom-secret-key", "GET /api/admin/providers memuat API key asli")

  r = await fetch(`${base}/api/admin/providers/delete`, {
    method: "POST", headers: hdr, body: JSON.stringify({ id: created.provider.id }),
  })
  assert(r.status === 200 && (await r.json()).ok, "hapus provider")

  r = await fetch(`${base}/v1/models`, { headers: hdr })
  const after = await r.json()
  const afterIds = (after.data ?? []).map((m) => m.id)
  assert(afterIds.includes("DeepSeek-V4.1-Flash-1214-Free") && afterIds.includes("free") && afterIds.includes("muse-ember") && !afterIds.includes("local-beta"), "setelah hapus, katalog kembali ke model adapter")

  const saved = JSON.parse(fs.readFileSync(providersFile, "utf8"))
  assert(Array.isArray(saved.providers) && saved.providers.length === 0, "file custom-providers.json ikut terhapus")
} finally {
  await bridge.stop()
  await Promise.all([
    new Promise((res) => fakeOpenference.close(res)),
    new Promise((res) => fakeCustom.close(res)),
  ])
  fs.rmSync(tmpDir, { recursive: true, force: true })
}
