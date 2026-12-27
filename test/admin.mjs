/** Tes dashboard & endpoint admin memakai env sementara dan upstream palsu. */
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { createBridge } from "../src/index.js"

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wrouter-admin-"))
const bridgeEnv = path.join(tmpDir, "wrouter.env")
const ofEnv = path.join(tmpDir, "openference.env")
const providersFile = path.join(tmpDir, "custom-providers.json")
fs.writeFileSync(bridgeEnv, "WROUTER_TOKEN=admin-test-token-123\nKILO_WEB_BRIDGE_TOKEN=admin-test-token-123\n")
fs.writeFileSync(ofEnv, "OPENFERENCE_BEARER_TOKEN=openference-session-test\n")
fs.writeFileSync(providersFile, JSON.stringify({ providers: [] }))
process.env.WROUTER_ENV_FILE = bridgeEnv
process.env.OPENFERENCE_ENV_FILE = ofEnv
process.env.CUSTOM_PROVIDERS_FILE = providersFile

const fakeOpenference = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1")
  const json = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" })
    res.end(JSON.stringify(body))
  }
  const auth = req.headers.authorization ?? ""
  if (auth !== "Bearer openference-session-test") return json(401, { error: "unauthorized" })
  if (url.pathname === "/api/me") return json(200, { id: 29653, email: "test@local", plan: "Promo" })
  if (url.pathname === "/api/user/me") {
    return json(200, { userId: 29653, usage: { todayRequests: 3, totalRequests: 10, totalTokens: 100, totalCost: 0 } })
  }
  if (url.pathname === "/api/models") {
    return json(200, { object: "list", data: [{ id: "DeepSeek-V4.1-Flash-1214-Free" }] })
  }
  return json(404, { error: "not_found" })
})

await new Promise((resolve) => fakeOpenference.listen(0, "127.0.0.1", resolve))

const bridge = await createBridge({
  port: 0,
  openferenceBaseUrl: `http://127.0.0.1:${fakeOpenference.address().port}`,
  freecodeSessionToken: "",
  pascalCookie: "",
  pascalProjectId: "",
  customProvidersFile: providersFile,
  log: () => {},
})
const base = `http://127.0.0.1:${bridge.server.address().port}`
const initialToken = bridge.config.secretToken
const hdr = (t = initialToken) => ({ Authorization: "Bearer " + t, "Content-Type": "application/json" })

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`)
  if (!cond) process.exitCode = 1
}

try {
  let r = await fetch(`${base}/dashboard`)
  const html = await r.text()
  assert(r.status === 200 && html.includes("WRouter"), "GET /dashboard -> HTML WRouter")

  r = await fetch(`${base}/api/admin/usage`)
  assert(r.status === 401, "admin without token -> 401")

  r = await fetch(`${base}/api/admin/usage`, { headers: hdr() })
  const usage = await r.json()
  assert(r.status === 200 && usage.userId === 29653 && typeof usage.usage?.totalRequests === "number", "GET /api/admin/usage")

  r = await fetch(`${base}/api/admin/auth`, { headers: hdr() })
  const auth = await r.json()
  assert(r.status === 200 && auth.valid === true && auth.email, `GET /api/admin/auth -> VALID (${auth.email})`)

  r = await fetch(`${base}/api/admin/auth/refresh`, {
    method: "POST", headers: hdr(), body: JSON.stringify({ token: "session_invalid_token_1234567890" }),
  })
  assert(r.status === 401, "refresh dengan token salah -> 401")
  const after = await (await fetch(`${base}/api/admin/auth`, { headers: hdr() })).json()
  assert(after.valid === true && after.tokenPreview === auth.tokenPreview, "token lama tetap utuh setelah refresh gagal")

  r = await fetch(`${base}/api/admin/keys`, { headers: hdr() })
  const keys = await r.json()
  assert(r.status === 200 && keys.bridgeTokenPreview.includes("…") && keys.openferenceTokenPreview.includes("…"), "GET /api/admin/keys -> preview tersamarkan")

  r = await fetch(`${base}/api/admin/keys/bridge`, { method: "POST", headers: hdr(), body: "{}" })
  const rotated = await r.json()
  assert(r.status === 200 && rotated.ok && rotated.token && rotated.token !== initialToken, "rotate API key -> key baru")
  assert(String(rotated.token).startsWith("wrouter-"), "generated API key memakai prefix wrouter-")
  assert((await fetch(`${base}/api/admin/keys`, { headers: hdr(initialToken) })).status === 401, "key lama ditolak setelah rotate")
  assert((await fetch(`${base}/v1/models`, { headers: hdr(rotated.token) })).status === 200, "key baru berfungsi untuk /v1/models")

  r = await fetch(`${base}/api/admin/logs`, { headers: hdr(rotated.token) })
  const logs = await r.json()
  assert(r.status === 200 && Array.isArray(logs.entries) && logs.entries.length > 0, "GET /api/admin/logs mengembalikan entri")
  assert(!JSON.stringify(logs).includes(rotated.token), "log tidak membocorkan API key")
  assert(!JSON.stringify(logs).includes("openference-session-test"), "log tidak membocorkan token Openference")

  r = await fetch(`${base}/api/admin/logs/clear`, { method: "POST", headers: hdr(rotated.token), body: "{}" })
  assert(r.status === 200 && (await r.json()).ok, "POST /api/admin/logs/clear")
} finally {
  await bridge.stop()
  await new Promise((resolve) => fakeOpenference.close(resolve))
  fs.rmSync(tmpDir, { recursive: true, force: true })
}
