import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(HERE, "../..")

export const WROUTER_ENV_FILE = path.join(ROOT, ".env.local")
export const LEGACY_BRIDGE_ENV_FILE = path.join(ROOT, "kilo-web-bridge", ".env.local")
export const OPENFERENCE_ENV_FILE = path.join(ROOT, "chatbot-source", ".env.local")
export const CUSTOM_PROVIDERS_FILE = path.join(ROOT, "data", "custom-providers.json")
export const LEGACY_CUSTOM_PROVIDERS_FILE = path.join(ROOT, "kilo-web-bridge", "custom-providers.json")

export function envPaths() {
  return {
    WROUTER_ENV_FILE: process.env.WROUTER_ENV_FILE || process.env.KILO_BRIDGE_ENV_FILE || WROUTER_ENV_FILE,
    LEGACY_BRIDGE_ENV_FILE,
    OPENFERENCE_ENV_FILE: process.env.OPENFERENCE_ENV_FILE || OPENFERENCE_ENV_FILE,
    CUSTOM_PROVIDERS_FILE: process.env.CUSTOM_PROVIDERS_FILE || CUSTOM_PROVIDERS_FILE,
    LEGACY_CUSTOM_PROVIDERS_FILE,
  }
}

export function readEnvFile(file) {
  const out = {}
  if (!file || !fs.existsSync(file)) return out
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith("#")) continue
    const eq = line.indexOf("=")
    if (eq > 0) out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
  }
  return out
}

export function writeEnvFile(file, updates) {
  const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""
  const lines = existing.split(/\r?\n/)
  const seen = new Set()
  const next = lines.map((line) => {
    const eq = line.indexOf("=")
    if (eq < 1 || line.trim().startsWith("#")) return line
    const key = line.slice(0, eq).trim()
    if (!(key in updates)) return line
    seen.add(key)
    return `${key}=${String(updates[key]).replace(/[\r\n]+/g, "")}`
  })
  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) next.push(`${key}=${String(value).replace(/[\r\n]+/g, "")}`)
  }
  const dir = path.dirname(file)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, next.join("\n").replace(/\n+$/, "") + "\n", { mode: 0o600 })
  fs.renameSync(tmp, file)
}

export function firstValue(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value) !== "") return value
  }
  return values.at(-1)
}

export function migrateLegacyData() {
  const paths = envPaths()
  if (!process.env.CUSTOM_PROVIDERS_FILE && !fs.existsSync(paths.CUSTOM_PROVIDERS_FILE) && fs.existsSync(paths.LEGACY_CUSTOM_PROVIDERS_FILE)) {
    fs.mkdirSync(path.dirname(paths.CUSTOM_PROVIDERS_FILE), { recursive: true })
    fs.copyFileSync(paths.LEGACY_CUSTOM_PROVIDERS_FILE, paths.CUSTOM_PROVIDERS_FILE)
  }
  if (!process.env.WROUTER_ENV_FILE && !process.env.KILO_BRIDGE_ENV_FILE && !fs.existsSync(paths.WROUTER_ENV_FILE) && fs.existsSync(paths.LEGACY_BRIDGE_ENV_FILE)) {
    fs.copyFileSync(paths.LEGACY_BRIDGE_ENV_FILE, paths.WROUTER_ENV_FILE)
  }
}
