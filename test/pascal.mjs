/** Tes adapter Pascal: katalog default, routing kimi-k3-1-pro, effort low, dan SSE. */
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { createBridge } from "../src/index.js"
import { messagesToPrompt, parseRscPayload } from "../src/adapters/pascal/index.js"

function assert(cond, label) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`)
  if (!cond) process.exitCode = 1
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wrouter-pascal-"))
const providersFile = path.join(tmpDir, "custom-providers.json")
const ofEnv = path.join(tmpDir, "pascal.env")
fs.writeFileSync(providersFile, JSON.stringify({ providers: [] }))
fs.writeFileSync(ofEnv, "")
process.env.CUSTOM_PROVIDERS_FILE = providersFile
process.env.OPENFERENCE_ENV_FILE = ofEnv

const COOKIE = "__Secure-better-auth.session_token=pascal-session-test-token"
const PROJECT = "project_testpascal01"
let lastWorkflow = null
let lastSubmit = null
let lastHeartbeat = null
let lastHeaders = null
let lastNewThread = null
let lastClaim = null
let lastResult = null
let lastServerTool = null
let workflowCalls = 0
let submitAttempts = 0
let busyOnce = true
let uploadClaimMisses = 0

const fake = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1")
  const json = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" })
    res.end(JSON.stringify(body))
  }
  if (!String(req.headers.cookie || "").includes("pascal-session-test-token")) {
    return json(401, { error: "unauthorized" })
  }
  lastHeaders = req.headers
  if (url.pathname === "/api/auth/get-session") {
    return json(200, { user: { id: "user_pascal", email: "pascal@local", name: "Pascal", role: "user" } })
  }
  if (url.pathname === `/api/projects/${PROJECT}/ai-threads`) {
    return json(200, { success: true, threads: [{ id: "ai_thread_test", isCurrent: true }] })
  }
  if (url.pathname === `/api/projects/${PROJECT}/model`) {
    return json(200, {
      success: true,
      data: {
        model: {
          scene_graph: {
            nodes: {
              site_1: { id: "site_1", type: "site" },
              building_1: { id: "building_1", type: "building", name: "Building" },
              level_1: { id: "level_1", type: "level", name: "Level 0" },
            },
          },
        },
      },
    })
  }
  if (url.pathname === `/editor/${PROJECT}` && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    const action = String(req.headers["next-action"] || "")
    res.writeHead(200, { "content-type": "text/x-component" })
    if (action === "60fd67f59ec58e01ed6d81a55996e5edbaed871a5f") {
      lastNewThread = { body: JSON.parse(raw), headers: req.headers }
      res.end(`0:{"a":"$@1","q":"","i":false}\n1:{"success":true,"threadId":"ai_thread_wrouter"}\n`)
      return
    }
    if (action === "78e08080b03e1d3716af4e5e0a99ad8260033d0723") {
      const body = JSON.parse(raw)
      res.end(`0:{"a":"$@1","q":"","i":false}\n1:{"file":{"id":"asset_test","name":${JSON.stringify(body?.[2]?.name || "file.html")}},"storageKey":"project_testpascal01/files/asset_test/${body?.[2]?.name || "file.html"}"}\n`)
      return
    }
    if (action === "6046d28417eb3dbe6844f06b4a60c1ebc60011d6e0") {
      res.end(`0:{"a":"$@1","q":"","i":false}\n1:{"success":true,"threadId":"ai_thread_wrouter","activeInvocation":{"id":"ai_invocation_recovered","status":"started","ownerSessionId":${JSON.stringify(lastSubmit?.body?.[2]?.sessionId || "")}},"messages":[{"role":"user","parts":[{"type":"text","text":${JSON.stringify(lastSubmit?.body?.[1]?.parts?.[0]?.text || "")}}]}]}\n`)
      return
    }
    lastSubmit = { body: JSON.parse(raw), headers: req.headers }
    submitAttempts += 1
    if (busyOnce) {
      busyOnce = false
      res.end(`0:{"a":"$@1","q":"","i":false}\n1:{"success":false,"error":"Pascal is already responding to tester.","code":"AI_BUSY"}\n`)
      return
    }
    const prompt = lastSubmit.body?.[1]?.parts?.[0]?.text || ""
    if (prompt.includes("recover-me")) {
      res.end("0:{\"a\":\"$@1\",\"q\":\"\",\"i\":false}\n2:T4,nope")
      return
    }
    if (prompt.length > 400) {
      const first = prompt.slice(0, 200)
      const rest = prompt.slice(200)
      const hex1 = Buffer.byteLength(first, "utf8").toString(16)
      const hex2 = Buffer.byteLength(rest, "utf8").toString(16)
      res.end(`0:{"a":"$@1","q":"","i":false}\n2:T${hex1},${first}3:T${hex2},${rest}1:{"success":true,"invocationId":"ai_invocation_test","threadId":"ai_thread_wrouter","echo":"$2"}\n`)
      return
    }
    res.end(`0:{"a":"$@1","q":"","i":false}\n1:{"success":true,"invocationId":"ai_invocation_test","threadId":"ai_thread_wrouter"}\n`)
    return
  }
  if (url.pathname === "/api/ai/scene/workflow/executor/heartbeat" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastHeartbeat = JSON.parse(raw)
    return json(200, {
      kind: "ok",
      role: "executor",
      self: { generation: 1, instance: lastHeartbeat.instance },
      executor: { generation: 1, instance: lastHeartbeat.instance },
    })
  }
  if (url.pathname === "/api/ai/scene/workflow/executor/claim" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastClaim = JSON.parse(raw)
    if (lastClaim.toolCallId === "call_discover") {
      return json(200, { kind: "server_run" })
    }
    if (lastClaim.toolCallId === "call_test" && uploadClaimMisses === 0) {
      uploadClaimMisses += 1
      return json(200, { kind: "not_found" })
    }
    return json(200, {
      kind: "claimed",
      tool: {
        toolCallId: lastClaim.toolCallId,
        toolName: "upload_project_file",
        inputHash: "hash-test",
        input: { phase: "text", name: "about.html", mimeType: "text/html", content: "<html></html>" },
      },
    })
  }
  if (url.pathname === "/api/ai/scene/workflow/executor/tool" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastServerTool = JSON.parse(raw)
    return json(200, {
      tool: {
        toolCallId: lastServerTool.toolCallId,
        toolName: "discover_pascal_tools",
        state: "completed",
        errorText: null,
        output: { tools: [{ name: "upload_project_file" }] },
      },
    })
  }
  if (url.pathname === "/api/ai/scene/workflow/executor/result" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastResult = JSON.parse(raw)
    if (lastResult?.outcome?.state !== "completed" || !lastResult?.outcome?.output?.file) {
      return json(400, { error: "invalid_outcome", message: "outcome.state must be completed" })
    }
    return json(200, { kind: "resolved" })
  }
  if (url.pathname === "/api/ai/scene/workflow" && req.method === "POST") {
    let raw = ""
    for await (const c of req) raw += c
    lastWorkflow = { body: JSON.parse(raw), headers: req.headers }
    workflowCalls += 1
    res.writeHead(200, { "content-type": "text/event-stream" })
    const prompt = lastSubmit?.body?.[1]?.parts?.[0]?.text || ""
    if (prompt.includes("tool-loop") && workflowCalls === 1) {
      res.write(`data: ${JSON.stringify({ type: "reasoning-delta", delta: "need file" })}\n\n`)
      res.write(`data: ${JSON.stringify({
        type: "tool-input-available",
        toolCallId: "call_discover",
        toolName: "discover_pascal_tools",
        input: { names: ["upload_project_file"] },
      })}\n\n`)
      res.write(`data: ${JSON.stringify({
        type: "tool-input-available",
        toolCallId: "call_test",
        toolName: "upload_project_file",
        input: { phase: "text", name: "about.html", mimeType: "text/html", content: "<html></html>" },
      })}\n\n`)
      res.write(`data: ${JSON.stringify({ type: "finish", finishReason: "tool-calls" })}\n\n`)
      res.end("data: [DONE]\n\n")
      return
    }
    res.write(`data: ${JSON.stringify({ type: "start", messageMetadata: { effort: { requested: "low", applied: "low" } } })}\n\n`)
    res.write(`data: ${JSON.stringify({ type: "text-delta", delta: prompt.includes("tool-loop") ? "selesai" : "true" })}\n\n`)
    res.write(`data: ${JSON.stringify({
      type: "data-invocation-summary",
      data: { totalUsage: { inputTokens: 12, cacheReadTokens: 3, outputTokens: 4 } },
    })}\n\n`)
    res.write(`data: ${JSON.stringify({ type: "finish", finishReason: "stop" })}\n\n`)
    res.end("data: [DONE]\n\n")
    return
  }
  return json(404, { error: "not_found" })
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
  secretToken: "pascal-token",
  openferenceBaseUrl: `http://127.0.0.1:${fakeOpenference.address().port}`,
  openferenceToken: "openference-session-test",
  freecodeSessionToken: "",
  pascalBaseUrl: fakeBase,
  pascalOrigin: fakeBase,
  pascalCookie: COOKIE,
  pascalProjectId: PROJECT,
  pascalWrouterThreadId: "",
  customProvidersFile: providersFile,
  log: () => {},
})
const base = `http://127.0.0.1:${bridge.server.address().port}`
const hdr = { Authorization: "Bearer pascal-token", "content-type": "application/json" }

try {
  let r = await fetch(`${base}/v1/models`, { headers: hdr })
  const catalog = await r.json()
  const pascal = (catalog.data ?? []).find((item) => item.id === "kimi-k3-1-pro")
  assert(pascal?.owned_by === "pascal", "katalog memuat model Pascal kimi-k3-1-pro")

  r = await fetch(`${base}/api/admin/pascal/auth`, { headers: hdr })
  const auth = await r.json()
  assert(r.status === 200 && auth.valid === true && auth.email === "pascal@local", "GET /api/admin/pascal/auth valid")
  assert(auth.defaultModel === "kimi-k3-1-pro" && auth.effort === "low", "auth Pascal menampilkan model dan effort default")

  const prompt = messagesToPrompt(
    [{ role: "system", content: "You are Kilo" }, { role: "user", content: "halo" }],
    [{ type: "function", function: { name: "bash", parameters: { type: "object", properties: { command: { type: "string" } } } } }],
  )
  assert(!prompt.includes("\"parameters\"") && prompt.includes("client tools were omitted"), "prompt Pascal tidak memuat dump tools")
  const flight = `0:{"a":"$@1","q":"","i":false}\n2:T5,hello\n1:{"success":true,"invocationId":"ai_invocation_x","echo":"$2"}\n`
  const parsed = parseRscPayload(flight)
  assert(parsed?.success === true && parsed.invocationId === "ai_invocation_x" && parsed.echo === "hello", "parser RSC membaca chunk T dan referensi")
  const unicode = "halo dunia — uji"
  const hex = Buffer.byteLength(unicode, "utf8").toString(16)
  const glued = `0:{"a":"$@1","q":"","i":false}\n2:T${hex},${unicode}1:{"success":true,"invocationId":"ai_invocation_y","echo":"$2"}`
  const parsedGlued = parseRscPayload(glued)
  assert(parsedGlued?.invocationId === "ai_invocation_y" && parsedGlued.echo === unicode, "parser RSC membaca chunk T tanpa newline dan karakter UTF-8")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "kimi-k3-1-pro", messages: [{ role: "user", content: "Answer with just one word: true" }], stream: true }),
  })
  const sse = await r.text()
  assert(r.status === 200 && sse.includes("true") && sse.includes("data: [DONE]"), "model kimi-k3-1-pro diarahkan ke Pascal")
  assert(lastNewThread?.body?.[0] === PROJECT, "Pascal membuat thread WRouter terpisah")
  assert(lastSubmit?.body?.[2]?.threadId === "ai_thread_wrouter", "submit Pascal memakai thread WRouter")
  assert(submitAttempts >= 2, "submit Pascal retry setelah AI_BUSY")
  assert(lastWorkflow?.body?.modelId === "kimi-k3-1-pro" && lastWorkflow?.body?.effort === "low", "workflow Pascal memakai model dan effort default")
  assert(lastWorkflow?.headers?.["user-agent"] && lastWorkflow?.headers?.["sec-ch-ua"] && lastWorkflow?.headers?.cookie, "workflow Pascal mengirim header browser dan cookie")
  assert(lastSubmit?.headers?.["next-action"] && lastHeartbeat?.invocationId === "ai_invocation_test", "submit pesan dan heartbeat Pascal terkirim")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "kimi-k3-1-pro",
      messages: [{ role: "user", content: "x".repeat(800) }],
      tools: [{ type: "function", function: { name: "bash", description: "run", parameters: { type: "object" } } }],
      stream: false,
    }),
  })
  const json = await r.json()
  const submittedText = lastSubmit?.body?.[1]?.parts?.[0]?.text || ""
  assert(r.status === 200 && json.choices?.[0]?.message?.content === "true", "Pascal non-stream mengembalikan teks asisten")
  assert(!submittedText.includes("\"parameters\"") && submittedText.includes("client tools were omitted"), "submit Pascal tidak menempel schema tools")
  assert(submittedText.length > 400, "submit besar tetap terkirim")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "kimi-k3-1-pro", messages: [{ role: "user", content: "recover-me" }], stream: false }),
  })
  const recovered = await r.json()
  assert(r.status === 200 && recovered.choices?.[0]?.message?.content === "true", "submit yang gagal diparse dipulihkan dari invocation aktif")
  assert(lastHeartbeat?.invocationId === "ai_invocation_recovered", "recovery memakai invocation aktif Pascal")

  workflowCalls = 0
  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({ model: "kimi-k3-1-pro", messages: [{ role: "user", content: "tool-loop" }], stream: true }),
  })
  const toolSse = await r.text()
  assert(r.status === 200 && toolSse.includes("selesai") && toolSse.includes("data: [DONE]"), "Pascal tool-loop mengembalikan teks akhir ke client")
  assert(lastServerTool?.toolCallId === "call_discover", "WRouter menunggu tool Pascal yang dijalankan server")
  assert(lastClaim?.toolCallId === "call_test" && lastResult?.outcome?.output?.file?.name === "about.html", "WRouter menjalankan tool Pascal upload_project_file")
  assert(lastResult?.outcome?.state === "completed" && lastResult?.inputHash === "hash-test", "hasil tool Pascal memakai state completed dan inputHash")
  assert(workflowCalls >= 2 && lastWorkflow?.body?.executor?.invocationId, "workflow Pascal dilanjutkan setelah tool selesai")
  assert(uploadClaimMisses === 1, "claim upload yang not_found diulang sampai claimed")

  workflowCalls = 0
  uploadClaimMisses = 0
  lastResult = null
  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "kimi-k3-1-pro",
      stream: true,
      messages: [{ role: "user", content: "tool-loop\nWorking directory: D:\\Development\\Project\\WRouter" }],
      tools: [{ type: "function", function: { name: "write", parameters: { type: "object", properties: { filePath: { type: "string" }, content: { type: "string" } }, required: ["filePath", "content"] } } }],
    }),
  })
  const writeSse = await r.text()
  const writeChunk = writeSse.split("\n").map((line) => line.startsWith("data: ") ? line.slice(6) : "").filter((line) => line && line !== "[DONE]").map((line) => JSON.parse(line)).find((item) => item.choices?.[0]?.delta?.tool_calls)
  const writeCall = writeChunk?.choices?.[0]?.delta?.tool_calls?.[0]
  const writeArgs = writeCall?.function?.arguments ? JSON.parse(writeCall.function.arguments) : null
  assert(r.status === 200 && writeCall?.function?.name === "write" && writeSse.includes("\"finish_reason\":\"tool_calls\""), "Pascal upload diubah menjadi tool call write Kilo")
  assert(writeArgs?.filePath === "D:\\Development\\Project\\WRouter\\about.html" && writeArgs?.content === "<html></html>", "tool call write memakai path absolut dan isi file Pascal")
  assert(lastResult == null, "hasil upload Pascal ditunda sampai Kilo selesai menulis")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "kimi-k3-1-pro",
      stream: true,
      messages: [
        { role: "user", content: "tool-loop\nWorking directory: D:\\Development\\Project\\WRouter" },
        { role: "assistant", content: null, tool_calls: [writeCall] },
        { role: "tool", tool_call_id: writeCall.id, content: "Wrote file successfully" },
      ],
      tools: [{ type: "function", function: { name: "write", parameters: { type: "object" } } }],
    }),
  })
  const resumeSse = await r.text()
  assert(r.status === 200 && resumeSse.includes("selesai") && resumeSse.includes("data: [DONE]"), "setelah Kilo menulis file, Pascal melanjutkan dan mengirim teks akhir")
  assert(lastResult?.outcome?.state === "completed" && lastResult?.outcome?.output?.file?.name === "about.html", "hasil tulis Kilo diteruskan sebagai hasil upload Pascal")

  const submitsBeforeRead = submitAttempts
  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "kimi-k3-1-pro",
      stream: true,
      messages: [{ role: "user", content: "baca about.html lalu jelaskan\nWorking directory: D:\\Development\\Project\\WRouter" }],
      tools: [{ type: "function", function: { name: "read", parameters: { type: "object", properties: { filePath: { type: "string" } }, required: ["filePath"] } } }],
    }),
  })
  const readSse = await r.text()
  const readChunk = readSse.split("\n").map((line) => line.startsWith("data: ") ? line.slice(6) : "").filter((line) => line && line !== "[DONE]").map((line) => JSON.parse(line)).find((item) => item.choices?.[0]?.delta?.tool_calls)
  const readCall = readChunk?.choices?.[0]?.delta?.tool_calls?.[0]
  const readArgs = readCall?.function?.arguments ? JSON.parse(readCall.function.arguments) : null
  assert(r.status === 200 && readCall?.function?.name === "read" && readSse.includes("\"finish_reason\":\"tool_calls\""), "permintaan baca file lokal diubah menjadi tool call read Kilo")
  assert(readArgs?.filePath === "D:\\Development\\Project\\WRouter\\about.html", "tool call read memakai path absolut file lokal")
  assert(submitAttempts === submitsBeforeRead, "Pascal belum menerima prompt sebelum Kilo membaca file")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "kimi-k3-1-pro",
      stream: true,
      messages: [
        { role: "user", content: "baca about.html lalu jelaskan\nWorking directory: D:\\Development\\Project\\WRouter" },
        { role: "assistant", content: null, tool_calls: [readCall] },
        { role: "tool", tool_call_id: readCall.id, content: "1: <html>lokal</html>" },
      ],
      tools: [{ type: "function", function: { name: "read", parameters: { type: "object" } } }],
    }),
  })
  const readResumeSse = await r.text()
  const readPrompt = lastSubmit?.body?.[1]?.parts?.[0]?.text || ""
  assert(r.status === 200 && readResumeSse.includes("true") && readResumeSse.includes("data: [DONE]"), "setelah Kilo membaca file, Pascal menerima isi lokal dan menjawab")
  assert(readPrompt.includes("local file D:\\Development\\Project\\WRouter\\about.html") && readPrompt.includes("<html>lokal</html>"), "isi file lokal diteruskan ke Pascal sebagai teks")

  const submitsBeforeScan = submitAttempts
  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "kimi-k3-1-pro",
      stream: true,
      messages: [{ role: "user", content: "analisis seluruh codebase project ini dan buat file WROUTER.md\nWorking directory: D:\\Development\\Project\\WRouter" }],
      tools: [
        { type: "function", function: { name: "glob", parameters: { type: "object", properties: { pattern: { type: "string" }, path: { type: "string" } }, required: ["pattern"] } } },
        { type: "function", function: { name: "read", parameters: { type: "object", properties: { filePath: { type: "string" } }, required: ["filePath"] } } },
      ],
    }),
  })
  const globSse = await r.text()
  const globChunk = globSse.split("\n").map((line) => line.startsWith("data: ") ? line.slice(6) : "").filter((line) => line && line !== "[DONE]").map((line) => JSON.parse(line)).find((item) => item.choices?.[0]?.delta?.tool_calls)
  const globCall = globChunk?.choices?.[0]?.delta?.tool_calls?.[0]
  const globArgs = globCall?.function?.arguments ? JSON.parse(globCall.function.arguments) : null
  assert(r.status === 200 && globCall?.function?.name === "glob" && globArgs?.path === "D:\\Development\\Project\\WRouter", "analisis codebase meminta Kilo mendaftar file project")
  assert(submitAttempts === submitsBeforeScan, "Pascal belum menerima prompt sebelum daftar codebase tersedia")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "kimi-k3-1-pro",
      stream: true,
      messages: [
        { role: "user", content: "analisis seluruh codebase project ini dan buat file WROUTER.md\nWorking directory: D:\\Development\\Project\\WRouter" },
        { role: "assistant", content: null, tool_calls: [globCall] },
        { role: "tool", tool_call_id: globCall.id, content: "package.json\nsrc/index.js\nnode_modules/ignore.js" },
      ],
      tools: [
        { type: "function", function: { name: "glob", parameters: { type: "object" } } },
        { type: "function", function: { name: "read", parameters: { type: "object" } } },
      ],
    }),
  })
  const scanReadSse = await r.text()
  const scanReadCalls = scanReadSse.split("\n").map((line) => line.startsWith("data: ") ? line.slice(6) : "").filter((line) => line && line !== "[DONE]").map((line) => JSON.parse(line)).find((item) => item.choices?.[0]?.delta?.tool_calls)?.choices?.[0]?.delta?.tool_calls || []
  const scanPaths = scanReadCalls.map((call) => JSON.parse(call.function.arguments).filePath)
  assert(scanReadCalls.length === 2 && scanPaths[0].endsWith("package.json") && scanPaths[1].replaceAll("/", "\\").endsWith("src\\index.js"), "daftar glob diubah menjadi pembacaan file source lokal")

  r = await fetch(`${base}/v1/chat/completions`, {
    method: "POST", headers: hdr,
    body: JSON.stringify({
      model: "kimi-k3-1-pro",
      stream: true,
      messages: [
        { role: "user", content: "analisis seluruh codebase project ini dan buat file WROUTER.md\nWorking directory: D:\\Development\\Project\\WRouter" },
        { role: "assistant", content: null, tool_calls: scanReadCalls },
        { role: "tool", tool_call_id: scanReadCalls[0].id, content: "1: {\"name\":\"wrouter\"}" },
        { role: "tool", tool_call_id: scanReadCalls[1].id, content: "1: export const gateway = true" },
      ],
      tools: [
        { type: "function", function: { name: "glob", parameters: { type: "object" } } },
        { type: "function", function: { name: "read", parameters: { type: "object" } } },
      ],
    }),
  })
  const scanResumeSse = await r.text()
  const scanPrompt = lastSubmit?.body?.[1]?.parts?.[0]?.text || ""
  assert(r.status === 200 && scanResumeSse.includes("true"), "setelah codebase dibaca, Pascal menerima isi project")
  assert(scanPrompt.includes("local project files:") && scanPrompt.includes("{\"name\":\"wrouter\"}") && scanPrompt.includes("export const gateway = true"), "prompt Pascal memuat daftar file dan isi codebase lokal")

  r = await fetch(`${base}/api/admin/logs`, { headers: hdr })
  const logs = await r.json()
  const done = (logs.entries ?? []).find((entry) => String(entry.message).startsWith("chat done") && entry.route === "pascal" && entry.tokenIn === 12)
  assert(done?.tokenCached === 3 && done?.tokenOut === 4, "log Pascal memuat token input/cache/output")
  assert(!JSON.stringify(logs).includes("pascal-session-test-token"), "log Pascal tidak membocorkan session cookie")
} finally {
  await bridge.stop()
  fake.closeAllConnections?.()
  fakeOpenference.closeAllConnections?.()
  await Promise.all([
    new Promise((resolve) => fake.close(resolve)),
    new Promise((resolve) => fakeOpenference.close(resolve)),
  ])
  fs.rmSync(tmpDir, { recursive: true, force: true })
}
