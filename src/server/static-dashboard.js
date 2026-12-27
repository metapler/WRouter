import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { sendJson } from "./http.js"

const DASHBOARD_DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "dashboard", "dist")
const DASHBOARD_INDEX = path.join(DASHBOARD_DIST, "index.html")
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
}

function safeDashboardFile(urlPath) {
  const relative = decodeURIComponent(urlPath.replace(/^\/dashboard\/?/, ""))
  const resolved = path.resolve(DASHBOARD_DIST, relative || "index.html")
  const root = path.resolve(DASHBOARD_DIST)
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null
  return resolved
}

export function serveDashboard(req, res, url, cors) {
  if (!fs.existsSync(DASHBOARD_INDEX)) {
    return sendJson(res, 404, {
      error: "not_found",
      message: "Dashboard is not built. Run npm install && npm run build in dashboard.",
    }, cors)
  }
  const requested = url.pathname === "/dashboard" || url.pathname === "/dashboard/"
    ? DASHBOARD_INDEX
    : safeDashboardFile(url.pathname)
  if (!requested) {
    return sendJson(res, 400, { error: "bad_request", message: "Invalid dashboard path" }, cors)
  }
  const file = fs.existsSync(requested) && fs.statSync(requested).isFile() ? requested : DASHBOARD_INDEX
  const type = MIME_TYPES[path.extname(file)] || "application/octet-stream"
  res.writeHead(200, { "content-type": type, "cache-control": "no-store", ...cors })
  return res.end(fs.readFileSync(file))
}
