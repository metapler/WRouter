export function sendJson(res, status, body, extra = {}) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    ...extra,
  })
  res.end(payload)
}

export function maskSecret(value) {
  const s = String(value ?? "")
  if (!s) return ""
  return s.length <= 16 ? s.slice(0, 4) + "…" : s.slice(0, 12) + "…" + s.slice(-4)
}
