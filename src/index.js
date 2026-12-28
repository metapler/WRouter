import fs from "node:fs"
import path from "node:path"
import { loadConfig } from "./config.js"
import { WRouterApp } from "./app.js"
import { ROOT } from "./util/env.js"
import { createLogger, loggerSink } from "./util/logger.js"

export async function createBridge(overrides = {}) {
  const testSink = typeof overrides.log === "function" && String(overrides.log).replace(/\s+/g, "") === "()=>{}"
  const sink = overrides.log ?? ((...args) => console.log(...args))
  fs.mkdirSync(path.join(ROOT, "data"), { recursive: true })
  const logger = overrides.logger ?? createLogger({
    file: overrides.logFile ?? (testSink ? null : path.join(ROOT, "data", "wrouter.log")),
    sink: testSink ? null : sink,
  })
  const log = loggerSink(logger)
  const config = loadConfig({ ...overrides, log })
  const app = new WRouterApp(config, logger)
  app.createHttpServer()
  await app.start()
  return app
}

export const createWRouter = createBridge

if (process.argv[1] && process.argv[1].replaceAll("\\", "/").endsWith("src/index.js")) {
  const log = (...args) => console.log(`[WRouter]`, ...args)
  const app = await createBridge({ log })
  log(`HTTP: http://${app.config.host}:${app.config.port}`)
  log(`Dashboard: http://${app.config.host}:${app.config.port}/dashboard`)
  log(`Log file: data/wrouter.log`)
  const shutdown = async () => {
    log("shutting down WRouter...")
    await app.stop()
    process.exit(0)
  }
  process.once("SIGINT", () => void shutdown())
  process.once("SIGTERM", () => void shutdown())
}
