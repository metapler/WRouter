/** Tes adapter freecode: katalog model, pemilihan fundedModel, dan streaming. */
import crypto from "node:crypto"
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { createBridge } from "../src/index.js"

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`)
  if (!cond) process.exitCode = 1
}

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

function encodeFrame(text, opcode = 0x81) {
  const data = Buffer.from(String(text))
  if (data.length < 126) {
    const header = Buffer.allocUnsafe(2)
    header[0] = opcode
    header[1] = data.length
    return Buffer.concat([header, data])
  }
  const header = Buffer.allocUnsafe(4)
  header[0] = opcode
  header[1] = 126
  header.writeUInt16BE(data.length, 2)
  return Buffer.concat([header, data])
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wrouter-freecode-"))
const providersFile = path.join(tmpDir, "custom-providers.json")
fs.writeFileSync(providersFile, JSON.stringify({ providers: [] }))
process.env.CUSTOM_PROVIDERS_FILE = providersFile

let lastPrompt = null
const sockets = new Set()
const fake = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1")
  const json = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" })
    res.end(JSON.stringify(body))
  }
  if (!String(req.headers.cookie || "").includes("__Secure-freecode.session_token=freecode-session-test")) {
    return json(401, { error: "unauthorized" })
  }
  if (url.pathname === "/api/workspace/bootstrap") {
    return json(200, { user: { id: "u1", email: "free@local", name: "Free", tier: "free" }, firstTaskAds: { receipt: "trial-receipt" } })
  }
  if (url.pathname === "/api/workspace/funded-models") {
    return json(200, {
      models: [
        { id: "free", label: "DeepSeek 4.1 Flash 12-14" },
        { id: "muse-ember", label: "Muse Ember 1.1" },
      ],
      defaultModel: "muse-ember",
    })
  }
  if (url.pathname === "/api/workspace/projects" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    const body = JSON.parse(raw)
    return json(201, { id: body.id, name: body.name, archived: false })
  }
  if (url.pathname.endsWith("/prompt") && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastPrompt = { url: req.url, search: url.search, body: JSON.parse(raw), cookie: req.headers.cookie }
    if (url.search) {
      return json(400, { error: { message: "prompt query is not allowed", query: url.search } })
    }
    if (String(lastPrompt.body.text || "").includes("force-prompt-400")) {
      return json(400, { error: { message: "prompt rejected by fake freecode" } })
    }
    if (String(lastPrompt.body.text || "").length >= 16000) {
      return json(400, { error: "Enter a request under 16,000 characters.", code: "prompt_too_long" })
    }
    json(202, { accepted: true, operationId: lastPrompt.body.operationId })
    const reply = lastPrompt.body.fundedModel === "muse-ember" ? "dari-muse" : "dari-free"
    const useDelta = String(lastPrompt.body.text || "").includes("pakai-delta")
    setTimeout(() => {
      for (const socket of sockets) {
        socket.write(encodeFrame(JSON.stringify({ type: "messages", messages: [], reasoningDelta: "pikir" })))
        if (useDelta) {
          socket.write(encodeFrame(JSON.stringify({ type: "delta", messageId: "msg_reply", part: 0, ordinal: 0, text: reply })))
        } else {
          socket.write(encodeFrame(JSON.stringify({
            type: "messages",
            messages: [{ id: "msg_reply", type: "assistant", content: [{ type: "text", text: reply }], usage: { input: 11, cacheRead: 5, output: 4 } }],
          }), 0x82))
        }
        socket.write(encodeFrame(JSON.stringify({
          type: "status",
          status: { busy: false, taskTurn: { id: `msg_${lastPrompt.body.operationId}`, outcome: "succeeded" } },
        })))
      }
    }, 30)
    return
  }
  return json(404, { error: "not_found" })
})

fake.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"]
  const accept = crypto.createHash("sha1").update(key + GUID).digest("base64")
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
    "Upgrade: websocket\r\n" +
    "Connection: Upgrade\r\n" +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  )
  sockets.add(socket)
  socket.on("close", () => sockets.delete(socket))
  socket.on("error", () => sockets.delete(socket))
})

await new Promise((resolve) => fake.listen(0, "127.0.0.1", resolve))
const fakeBase = `http://127.0.0.1:${fake.address().port}`

const fakeOpenference = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json" })
  res.end(JSON.stringify({ object: "list", data: [{ id: "DeepSeek-V4.1-Flash-1214-Free" }] }))
})
await new Promise((resolve) => fakeOpenference.listen(0, "127.0.0.1", resolve))

const bridge = await createBridge({
  port: 0,
  secretToken: "freecode-token",
  openferenceBaseUrl: `http://127.0.0.1:${fakeOpenference.address().port}`,
  openferenceToken: "openference-session-test",
  freecodeBaseUrl: fakeBase,
  freecodeSessionToken: "freecode-session-test",
  customProvidersFile: providersFile,
  log: () => {},
})
const base = `http://127.0.0.1:${bridge.server.address().port}`
const hdr = { Authorization: "Bearer freecode-token", "content-type": "application/json" }

try {
  let r = await fetch(`${base}/v1/models`, { headers: hdr })
  const catalog = await r.json()
  const ids = (catalog.data ?? []).map((m) => m.id)
  assert(ids.includes("free") && ids.includes("muse-ember"), "katalog memuat model freecode")
  assert(catalog.data.find((m) => m.id === "free")?.name === "DeepSeek 4.1 Flash 12-14", "label model free tersedia")
  assert(catalog.data.find((m) => m.id === "muse-ember")?.owned_by === "freecode", "owned_by muse-ember = freecode")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "muse-ember", messages: [{ role: "user", content: "katakan halo" }], stream: true }),
  })
  const sse = await r.text()
  assert(r.status === 200 && sse.includes("dari-muse") && sse.includes("data: [DONE]"), "model muse-ember diarahkan ke freecode")
  assert(lastPrompt?.body?.fundedModel === "muse-ember", "prompt freecode memakai fundedModel muse-ember")
  assert(!String(lastPrompt?.search || ""), "prompt freecode dikirim tanpa query view/adTrial")
  assert(!String(lastPrompt?.url || "").includes("adTrial="), "prompt freecode tidak menyertakan adTrial")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "free", messages: [{ role: "user", content: "katakan halo" }], stream: false }),
  })
  const json = await r.json()
  assert(r.status === 200 && json.choices?.[0]?.message?.content === "dari-free", "model free non-stream mengembalikan teks asisten")
  assert(lastPrompt?.body?.fundedModel === "free", "prompt freecode memakai fundedModel free")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "muse-ember",
      messages: [{ role: "user", content: "pakai tools kilo" }],
      tools: [{ type: "function", function: { name: "bash", parameters: { type: "object", properties: { command: { type: "string" } } } } }],
      stream: false,
    }),
  })
  const toolsJson = await r.json()
  assert(r.status === 200 && toolsJson.choices?.[0]?.message?.content === "dari-muse", "request dengan tools tetap mendapat teks freecode")
  assert(!String(lastPrompt?.body?.text || "").includes("tools:"), "prompt freecode tidak menempel daftar tools Kilo Code")
  assert(!String(lastPrompt?.body?.text || "").includes("\"parameters\""), "prompt freecode tidak memuat schema tools")

  const longSystem = "S".repeat(18000)
  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "muse-ember",
      messages: [
        { role: "system", content: longSystem },
        { role: "user", content: "pesan lama yang boleh dibuang jika perlu" },
        { role: "assistant", content: "jawaban lama" },
        { role: "user", content: "PERMINTAAN-TERAKHIR-KILO" },
      ],
      stream: false,
    }),
  })
  const longJson = await r.json()
  assert(r.status === 200 && longJson.choices?.[0]?.message?.content === "dari-muse", "prompt panjang Kilo Code tetap diterima freecode")
  assert(String(lastPrompt?.body?.text || "").length < 16000, "prompt freecode dipotong di bawah 16.000 karakter")
  assert(String(lastPrompt?.body?.text || "").includes("PERMINTAAN-TERAKHIR-KILO"), "prompt terpotong tetap memuat permintaan user terakhir")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "free", messages: [{ role: "user", content: "pakai-delta" }], stream: true }),
  })
  const deltaSse = await r.text()
  assert(r.status === 200 && deltaSse.includes("dari-free") && deltaSse.includes("data: [DONE]"), "frame delta WebSocket diteruskan sebagai teks asisten")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "muse-ember", messages: [{ role: "user", content: "force-prompt-400" }], stream: true }),
  })
  const failedSse = await r.text()
  assert(r.status === 200 && failedSse.includes("prompt rejected by fake freecode"), "error prompt 400 menampilkan body JSON, bukan [object Object]")
  assert(!failedSse.includes("[object Object]"), "error prompt tidak memakai String(object)")

  r = await fetch(`${base}/api/health`, { headers: hdr })
  assert(r.status === 200, "proses gateway tetap hidup setelah prompt freecode 400")

  r = await fetch(`${base}/api/admin/logs`, { headers: hdr })
  const logs = await r.json()
  const done = (logs.entries ?? []).find((entry) => String(entry.message).startsWith("chat done") && entry.route === "freecode" && entry.tokenIn === 11)
  assert(done?.tokenCached === 5 && done?.tokenOut === 4, "log freecode memuat token input/cacheRead/output")
  assert(!JSON.stringify(logs).includes("freecode-session-test"), "log freecode tidak membocorkan session token")
  assert(JSON.stringify(logs).includes("prompt rejected by fake freecode"), "log freecode menyimpan pesan error JSON")
} finally {
  await bridge.stop()
  for (const socket of sockets) socket.destroy()
  fake.closeAllConnections?.()
  fakeOpenference.closeAllConnections?.()
  await Promise.all([
    new Promise((resolve) => fake.close(resolve)),
    new Promise((resolve) => fakeOpenference.close(resolve)),
  ])
  fs.rmSync(tmpDir, { recursive: true, force: true })
}
