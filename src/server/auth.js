import crypto from "node:crypto"

export function authorized(req, secretToken) {
  const auth = req.headers.authorization ?? ""
  const match = /^Bearer\s+(.+)$/i.exec(auth)
  if (!match) return false
  const a = Buffer.from(match[1])
  const b = Buffer.from(secretToken)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}
