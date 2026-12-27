export const MAX_BODY = 32 * 1024 * 1024

export function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    let settled = false
    const chunks = []
    const fail = (err) => {
      if (settled) return
      settled = true
      reject(err)
    }
    req.on("data", (c) => {
      if (settled) return
      size += c.length
      if (size > MAX_BODY) {
        fail(Object.assign(new Error(`Body too large (limit ${MAX_BODY} bytes)`), { status: 413 }))
        req.resume()
        return
      }
      chunks.push(c)
    })
    req.on("end", () => {
      if (settled) return
      settled = true
      const raw = Buffer.concat(chunks).toString("utf8")
      if (!raw) return resolve({})
      try { resolve(JSON.parse(raw)) } catch { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })) }
    })
    req.on("error", fail)
  })
}
