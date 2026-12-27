import crypto from "node:crypto"
import { envPaths, firstValue, migrateLegacyData, readEnvFile } from "./util/env.js"

export { envPaths, readEnvFile, writeEnvFile } from "./util/env.js"

export function loadConfig(overrides = {}) {
  migrateLegacyData()
  const paths = envPaths()
  const wrouterEnv = readEnvFile(paths.WROUTER_ENV_FILE)
  const legacyEnv = readEnvFile(paths.LEGACY_BRIDGE_ENV_FILE)
  const openferenceEnv = readEnvFile(paths.OPENFERENCE_ENV_FILE)
  const env = { ...openferenceEnv, ...legacyEnv, ...wrouterEnv, ...process.env }
  const token = overrides.secretToken ?? firstValue(env.WROUTER_TOKEN, env.KILO_WEB_BRIDGE_TOKEN, crypto.randomBytes(24).toString("hex"))
  const cors = overrides.corsOrigins ?? firstValue(env.WROUTER_CORS, env.KILO_WEB_BRIDGE_CORS, "*")
  return {
    host: overrides.host ?? firstValue(env.WROUTER_HOST, env.KILO_WEB_BRIDGE_HOST, "127.0.0.1"),
    port: Number(overrides.port ?? firstValue(env.WROUTER_PORT, env.KILO_WEB_BRIDGE_PORT, 2678)),
    secretToken: token,
    corsOrigins: String(cors).split(",").map((s) => s.trim()).filter(Boolean),
    openferenceBaseUrl: overrides.openferenceBaseUrl ?? env.OPENFERENCE_BASE_URL ?? "https://chat.openference.com",
    openferenceToken: overrides.openferenceToken ?? env.OPENFERENCE_BEARER_TOKEN ?? "",
    openferenceCfClearance: overrides.openferenceCfClearance ?? env.OPENFERENCE_CF_CLEARANCE ?? "",
    openferenceUserAgent: overrides.openferenceUserAgent ?? env.OPENFERENCE_USER_AGENT ?? "",
    openferenceModel: overrides.openferenceModel ?? env.OPENFERENCE_DEFAULT_MODEL ?? "DeepSeek-V4.1-Flash-1214-Free",
    freecodeBaseUrl: overrides.freecodeBaseUrl ?? env.FREECODE_BASE_URL ?? "https://auth.freecode.sh",
    freecodeOrigin: overrides.freecodeOrigin ?? env.FREECODE_ORIGIN ?? "https://freecode.sh",
    freecodeSessionToken: overrides.freecodeSessionToken ?? env.FREECODE_SESSION_TOKEN ?? "",
    freecodeUserAgent: overrides.freecodeUserAgent ?? env.FREECODE_USER_AGENT ?? env.OPENFERENCE_USER_AGENT ?? "",
    freecodeDefaultModel: overrides.freecodeDefaultModel ?? env.FREECODE_DEFAULT_MODEL ?? "muse-ember",
    pascalBaseUrl: overrides.pascalBaseUrl ?? env.PASCAL_BASE_URL ?? "https://editor.pascal.app",
    pascalOrigin: overrides.pascalOrigin ?? env.PASCAL_ORIGIN ?? "https://editor.pascal.app",
    pascalCookie: overrides.pascalCookie ?? env.PASCAL_COOKIE ?? "",
    pascalProjectId: overrides.pascalProjectId ?? env.PASCAL_PROJECT_ID ?? "",
    pascalThreadId: overrides.pascalThreadId ?? env.PASCAL_THREAD_ID ?? "",
    pascalWrouterThreadId: overrides.pascalWrouterThreadId ?? env.PASCAL_WROUTER_THREAD_ID ?? "",
    pascalNewThreadAction: overrides.pascalNewThreadAction ?? env.PASCAL_NEW_THREAD_ACTION ?? "",
    pascalLoadThreadAction: overrides.pascalLoadThreadAction ?? env.PASCAL_LOAD_THREAD_ACTION ?? "",
    pascalUserAgent: overrides.pascalUserAgent ?? env.PASCAL_USER_AGENT ?? env.OPENFERENCE_USER_AGENT ?? "",
    pascalDefaultModel: overrides.pascalDefaultModel ?? env.PASCAL_DEFAULT_MODEL ?? "kimi-k3-1-pro",
    pascalDefaultEffort: overrides.pascalDefaultEffort ?? env.PASCAL_DEFAULT_EFFORT ?? "low",
    pascalSubmitAction: overrides.pascalSubmitAction ?? env.PASCAL_SUBMIT_ACTION ?? "",
    pascalDeploymentId: overrides.pascalDeploymentId ?? env.PASCAL_DEPLOYMENT_ID ?? "",
    customProvidersFile: overrides.customProvidersFile ?? paths.CUSTOM_PROVIDERS_FILE,
    log: overrides.log ?? (() => {}),
  }
}
