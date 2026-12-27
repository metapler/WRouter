/**
 * Klien lokal untuk sumber chat bot Openference / DeYin.
 * Tanpa dependency eksternal (Node >= 22: fetch + WebSocket bawaan).
 *
 * Kontrak: docs/openference-har-analysis.md & docs/openference-host-protocol.md
 *
 * Contoh:
 *   node openference-client.mjs me
 *   node openference-client.mjs models
 *   node openference-client.mjs chat "katakan halo"
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REQUEST_TIMEOUT_MS = 120_000;

export function loadEnv(file = path.join(HERE, ".env.local")) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

/** Parser SSE inkremental untuk text/event-stream. */
async function* parseSse(body, signal) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read(signal ? { signal } : undefined);
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      let sep;
      while ((sep = buffer.indexOf("\n\n")) !== -1) {
        const block = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        for (const line of block.split("\n")) {
          if (line.startsWith("data:")) yield line.slice(5).trim();
        }
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split("\n")) {
        if (line.startsWith("data:")) yield line.slice(5).trim();
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export class OpenferenceClient {
  constructor(opts = {}) {
    const env = loadEnv();
    this.baseUrl = (opts.baseUrl ?? env.OPENFERENCE_BASE_URL ?? "https://chat.openference.com").replace(/\/+$/, "");
    this.wsUrl = opts.wsUrl ?? env.OPENFERENCE_WS_URL ?? this.baseUrl.replace(/^http/, "ws") + "/host";
    this.token = opts.token ?? env.OPENFERENCE_BEARER_TOKEN ?? "";
    this.defaultModel = opts.model ?? env.OPENFERENCE_DEFAULT_MODEL ?? "DeepSeek-V4.1-Flash-1214-Free";
    if (!this.token) throw new Error("OPENFERENCE_BEARER_TOKEN kosong. Isi chatbot-source/.env.local");

    this.ws = undefined;
    this.ready = undefined;
    this.connGen = 0;
    this.nextId = 1;
    this.pending = new Map();
    this.queue = [];
    this.workspaceRoot = null;
    this._handlers = { event: new Set(), agentEvent: new Set(), data: new Set(), exit: new Set() };
  }

  _headers(extra = {}) {
    return {
      authorization: `Bearer ${this.token}`,
      "content-type": "application/json",
      ...extra,
    };
  }

  async _getJson(pathname) {
    const res = await fetch(`${this.baseUrl}${pathname}`, { headers: this._headers() });
    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${pathname}: ${typeof data === "string" ? data.slice(0, 300) : JSON.stringify(data).slice(0, 300)}`);
    return data;
  }

  me() {
    return this._getJson("/api/me");
  }

  models() {
    return this._getJson("/api/models").then((r) => r.data ?? []);
  }

  /** Streaming OpenAI-compatible; menghasilkan event ternormalisasi. */
  async *chatCompletions({ prompt, messages, model = this.defaultModel, reasoning = { enabled: true }, signal } = {}) {
    const body = {
      model,
      messages: messages ?? [{ role: "user", content: prompt }],
      stream: true,
      stream_options: { include_usage: true },
      reasoning,
    };
    const res = await fetch(`${this.baseUrl}/api/chat/completions`, {
      method: "POST",
      headers: this._headers(),
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} /api/chat/completions: ${text.slice(0, 400)}`);
    }
    for await (const data of parseSse(res.body, signal)) {
      if (data === "[DONE]") {
        yield { type: "done" };
        break;
      }
      let chunk;
      try { chunk = JSON.parse(data); } catch { continue; }
      const choice = chunk.choices?.[0];
      const delta = choice?.delta ?? {};
      if (delta.reasoning_content) yield { type: "reasoning_delta", delta: delta.reasoning_content };
      if (delta.content) yield { type: "message_delta", delta: delta.content };
      if (chunk.usage) yield { type: "usage", usage: chunk.usage };
      if (choice?.finish_reason) yield { type: "finish", reason: choice.finish_reason, id: chunk.id };
    }
  }

  _emit(kind, payload) {
    for (const fn of this._handlers[kind]) {
      try { fn(payload); } catch (err) { console.error("[openference-client] handler error:", err); }
    }
  }

  on(kind, fn) {
    if (!this._handlers[kind]) throw new Error(`Unknown event kind: ${kind}`);
    this._handlers[kind].add(fn);
    return () => this._handlers[kind].delete(fn);
  }

  _raw(msg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  _onMessage(frame) {
    let msg;
    try { msg = JSON.parse(frame.data); } catch { return; }
    switch (msg.type) {
      case "auth.ok":
        this.workspaceRoot = msg.workspaceRoot ?? null;
        this._flushQueue();
        break;
      case "auth.err":
        this._failPending(new Error(`Host auth.err: ${msg.message}`));
        this.ws?.close();
        break;
      case "reply": {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        clearTimeout(p.timer);
        msg.ok ? p.resolve(msg.result) : p.reject(new Error(msg.error ?? "Host reply error"));
        break;
      }
      case "term.data":
        this._emit("data", { id: msg.termId, data: msg.data });
        break;
      case "term.exit":
        this._emit("exit", { id: msg.termId, exitCode: msg.exitCode });
        break;
      case "agent.event":
        this._emit("agentEvent", msg.envelope);
        break;
      case "git.changed":
      case "repo.progress":
        break;
    }
    this._emit("event", msg);
  }

  _flushQueue() {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    for (const msg of this.queue.splice(0)) this._raw(msg);
  }

  _failPending(err) {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(err);
    }
    this.pending.clear();
  }

  connectHost() {
    if (this.ready && this.ws?.readyState === WebSocket.OPEN) return this.ready;
    this.ready = undefined;
    const gen = ++this.connGen;
    this.ready = new Promise((resolve, reject) => {
      let settled = false;
      const ok = () => { if (!settled && gen === this.connGen) { settled = true; resolve(); } };
      const err = (e) => { if (!settled && gen === this.connGen) { settled = true; reject(e); } };
      try {
        const ws = new WebSocket(this.wsUrl);
        this.ws = ws;
        ws.onopen = () => this._raw({ type: "auth", token: this.token });
        ws.onmessage = (m) => {
          if (gen !== this.connGen || this.ws !== ws) return;
          this._onMessage(m);
          if (m.data) {
            try {
              const f = JSON.parse(m.data);
              if (f.type === "auth.ok") ok();
              else if (f.type === "auth.err") err(new Error(`Host auth.err: ${f.message}`));
            } catch { /* ignore */ }
          }
        };
        ws.onerror = () => { /* onclose menangani error */ };
        ws.onclose = () => {
          if (this.ws !== ws) return;
          this.ws = undefined;
          this.ready = undefined;
          this._failPending(new Error("Host disconnected"));
          err(new Error("Host disconnected"));
        };
      } catch (e) { err(e); }
    });
    return this.ready;
  }

  async invoke(build) {
    await this.connectHost();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error("Host request timed out"));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      this._raw(build(id));
    });
  }

  fireAndForget(msg) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this._flushQueue();
      this._raw(msg);
    } else {
      this.queue.push(msg);
      this.connectHost().then(() => { this._flushQueue(); this._raw(msg); }).catch(() => {});
    }
  }

  // --- API agent tingkat tinggi (protokol /host) ---
  startAgent(params) {
    return this.invoke((id) => ({ type: "agent.start", id, ...params }));
  }
  stopAgent(threadId) {
    this.fireAndForget({ type: "agent.stop", threadId });
  }
  resetSession(threadId) {
    return this.invoke((id) => ({ type: "agent.resetSession", id, threadId }));
  }
  approve(requestId, decision = "allow") {
    this.fireAndForget({ type: "agent.approve", requestId, decision });
  }
  reject(requestId) {
    this.approve(requestId, "deny");
  }
  answerQuestion(requestId, answers) {
    this.fireAndForget({ type: "agent.answer", requestId, answers });
  }
  disposeShell(threadId) {
    this.fireAndForget({ type: "agent.disposeShell", threadId });
  }

  close() {
    this.connGen++;
    this._failPending(new Error("Client closed"));
    this.ws?.close();
    this.ws = undefined;
    this.ready = undefined;
  }
}

// --- CLI sederhana untuk verifikasi kredensial & streaming ---
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  const client = new OpenferenceClient();
  try {
    if (cmd === "me") {
      console.log(JSON.stringify(await client.me(), null, 2));
    } else if (cmd === "models") {
      const models = await client.models();
      console.log(`Total model: ${models.length}`);
      for (const m of models.slice(0, 10)) console.log(`  ${m.id} (tools=${m.capabilities?.tool_calling})`);
    } else if (cmd === "chat") {
      const prompt = args.join(" ");
      if (!prompt) throw new Error("Usage: node openference-client.mjs chat <prompt>");
      for await (const ev of client.chatCompletions({ prompt })) {
        if (ev.type === "reasoning_delta") process.stdout.write(`[think] ${ev.delta}`);
        else if (ev.type === "message_delta") process.stdout.write(ev.delta);
        else if (ev.type === "usage") console.log("\n[usage]", JSON.stringify(ev.usage));
        else if (ev.type === "done") console.log("\n[done]");
      }
    } else if (cmd === "host") {
      client.on("event", (msg) => console.log("[host]", msg.type, JSON.stringify(msg).slice(0, 300)));
      await client.connectHost();
      console.log("Host connected, workspaceRoot:", client.workspaceRoot);
      client.close();
    } else {
      console.log("Usage: node openference-client.mjs <me|models|chat \"prompt\"|host>");
    }
  } catch (err) {
    console.error("ERROR:", err.message);
    process.exitCode = 1;
  }
}
