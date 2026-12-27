import fs from "node:fs"
import path from "node:path"

const LEVELS = new Set(["debug", "info", "warn", "error"])

export function redactSecrets(value) {
  return String(value ?? "")
    .replace(/(Bearer\s+)[^\s]+/gi, "$1[redacted]")
    .replace(/(session_[A-Za-z0-9]+)/g, "session_[redacted]")
    .replace(/(__Secure-freecode\.session_token=)[^;\s]+/gi, "$1[redacted]")
    .replace(/(__Secure-better-auth\.[^=;\s]+=)[^;\s]+/gi, "$1[redacted]")
    .replace(/(better-auth\.[^=;\s]+=)[^;\s]+/gi, "$1[redacted]")
    .replace(/(sk-[A-Za-z0-9._-]{8,})/g, "sk-[redacted]")
    .replace(/((?:api[_-]?key|token|authorization|cookie|password)\s*[:=]\s*)[^\s,;]+/gi, "$1[redacted]")
}

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== "object") return {}
  const out = {}
  for (const [key, value] of Object.entries(meta)) {
    if (value == null) continue
    if (typeof value === "string") out[key] = redactSecrets(value)
    else if (typeof value === "number" || typeof value === "boolean") out[key] = value
    else out[key] = redactSecrets(JSON.stringify(value)).slice(0, 500)
  }
  return out
}

export function createLogger({ file = null, sink = null, maxEntries = 2000 } = {}) {
  const entries = []
  let seq = 0

  function write(level, message, meta = {}) {
    const entry = {
      id: ++seq,
      ts: new Date().toISOString(),
      level: LEVELS.has(level) ? level : "info",
      message: redactSecrets(message),
      ...sanitizeMeta(meta),
    }
    entries.push(entry)
    if (entries.length > maxEntries) entries.shift()
    const line = `${entry.ts} ${entry.level.toUpperCase()} ${entry.message}`
    if (typeof sink === "function") sink(line)
    if (file) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.appendFileSync(file, JSON.stringify(entry) + "\n")
      } catch {
        // Logging must never break request handling.
      }
    }
    return entry
  }

  return {
    debug: (message, meta) => write("debug", message, meta),
    info: (message, meta) => write("info", message, meta),
    warn: (message, meta) => write("warn", message, meta),
    error: (message, meta) => write("error", message, meta),
    write,
    list({ level = "", q = "", limit = 300, after = 0 } = {}) {
      const query = String(q ?? "").trim().toLowerCase()
      const wanted = String(level ?? "").trim().toLowerCase()
      const filtered = entries.filter((entry) => {
        if (after && entry.id <= Number(after)) return false
        if (wanted && wanted !== "all" && entry.level !== wanted) return false
        if (!query) return true
        return JSON.stringify(entry).toLowerCase().includes(query)
      })
      const size = Math.min(Math.max(Number(limit) || 300, 1), 1000)
      return {
        total: entries.length,
        entries: filtered.slice(-size),
      }
    },
    clear() {
      entries.length = 0
      return { ok: true }
    },
  }
}

export function loggerSink(logger) {
  return (...args) => {
    const message = args.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(" ")
    const level = /error|fail|rejected|denied/i.test(message) ? "error" : /warn/i.test(message) ? "warn" : "info"
    logger.write(level, message)
  }
}
