function canonicalOrigin(origin) {
  if (!origin || origin === "null") return origin
  try {
    const url = new URL(origin)
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]" || url.hostname === "::1") {
      url.hostname = "127.0.0.1"
    }
    return url.origin
  } catch {
    return origin
  }
}

function originAllowed(origin, patterns) {
  if (!origin) return true
  if (patterns.includes("*")) return true
  if (origin === "null") {
    return patterns.includes("null") || patterns.some((pattern) => /localhost|127\.0\.0\.1|\[::1\]/.test(pattern))
  }
  if (/^vscode-(webview|file):\/\//i.test(origin)) return true
  const candidates = new Set([origin, canonicalOrigin(origin)])
  for (const pattern of patterns) {
    const variants = new Set([pattern, canonicalOrigin(pattern)])
    for (const candidate of candidates) {
      for (const variant of variants) {
        if (candidate === variant) return true
        const re = new RegExp("^" + variant.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$")
        if (re.test(candidate) || re.test(origin)) return true
      }
    }
  }
  return false
}

export function corsHeaders(req, corsOrigins) {
  const origin = req.headers.origin
  const allow = originAllowed(origin, corsOrigins)
  const requestedHeaders = req.headers["access-control-request-headers"]
  const out = { Vary: "Origin" }
  if (!allow) return out
  out["Access-Control-Allow-Origin"] = origin || "*"
  out["Access-Control-Allow-Headers"] = requestedHeaders || "Authorization, Content-Type"
  out["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
  if (req.headers["access-control-request-private-network"] === "true") {
    out["Access-Control-Allow-Private-Network"] = "true"
  }
  return out
}
