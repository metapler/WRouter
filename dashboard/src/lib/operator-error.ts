export type OperatorAction = "openference" | "freecode" | "pascal" | "logs" | "signin"

export type ExplainedError = {
  summary: string
  next: string
  detail: string
  action?: OperatorAction
}

function parseJson(text: string): unknown {
  const trimmed = text.trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed)
  } catch {
    const start = trimmed.indexOf("{")
    if (start < 0) return null
    try {
      return JSON.parse(trimmed.slice(start))
    } catch {
      return null
    }
  }
}

function readPayload(data: unknown): { message: string; code: string } {
  if (!data || typeof data !== "object") return { message: "", code: "" }
  const obj = data as Record<string, unknown>
  const nested = obj.error
  if (nested && typeof nested === "object") {
    const err = nested as Record<string, unknown>
    return {
      message: typeof err.message === "string" ? err.message : "",
      code: typeof err.code === "string" ? err.code : "",
    }
  }
  return {
    message:
      typeof obj.message === "string"
        ? obj.message
        : typeof nested === "string"
          ? nested
          : "",
    code: typeof obj.error === "string" ? obj.error : typeof obj.code === "string" ? obj.code : "",
  }
}

function nextStep(status: number, message: string, code: string): Pick<ExplainedError, "next" | "action"> {
  const text = `${code} ${message}`.toLowerCase()
  if (status === 401 || text.includes("bearer token") || text.includes("api key is wrong")) {
    return { next: "Sign in again with the current WRouter API key.", action: "signin" }
  }
  if (status === 402 || code === "free_model_requires_credits" || text.includes("credit")) {
    return {
      next: "Open Openference and check the credit balance, or choose a model that does not need that credit.",
      action: "openference",
    }
  }
  if (code === "openference_not_configured" || text.includes("openference_bearer") || text.includes("session token")) {
    return { next: "Open Openference, paste a new session token, then click Test and save token.", action: "openference" }
  }
  if (code === "freecode_not_configured" || text.includes("freecode")) {
    return { next: "Open freecode.sh, paste a new session cookie, then click Test and save session.", action: "freecode" }
  }
  if (code === "pascal_not_configured" || text.includes("pascal")) {
    return { next: "Open Pascal, paste a new session cookie and project ID, then click Test and save session.", action: "pascal" }
  }
  if (status === 404 || text.includes("model")) {
    return { next: "Choose a model from the catalog, or add that Model ID on Direct API.", action: "logs" }
  }
  return { next: "Open Logs to see which route handled the request, then fix that source and send the test again.", action: "logs" }
}

export function explainHttpFailure(status: number, body: string): ExplainedError {
  const payload = readPayload(parseJson(body))
  const summary = payload.message || (body.trim() ? body.trim().slice(0, 180) : `The gateway returned status ${status}.`)
  const step = nextStep(status, summary, payload.code)
  return {
    summary,
    next: step.next,
    detail: body.trim(),
    action: step.action,
  }
}

export function explainThrown(error: unknown): ExplainedError {
  const message = error instanceof Error ? error.message : "The model test failed."
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return {
      summary: "The dashboard could not reach WRouter.",
      next: "Confirm the gateway is running on this machine, then send the test again.",
      detail: message,
    }
  }
  if (/stream is not available/i.test(message)) {
    return {
      summary: "The gateway did not return a reply stream.",
      next: "Send the test again. If it fails once more, open Logs and check the route.",
      detail: message,
      action: "logs",
    }
  }
  return {
    summary: message,
    next: "Open Logs to see which route handled the request, then send the test again.",
    detail: message,
    action: "logs",
  }
}

export function explainLogText(message: string, rawError?: string): ExplainedError | null {
  const source = rawError || message
  if (!source) return null
  const payload = readPayload(parseJson(source))
  if (!payload.message && !rawError && !message.includes("{")) return null
  const statusMatch = message.match(/\b(\d{3})\b/)
  const status = statusMatch ? Number(statusMatch[1]) : 0
  const summary = payload.message || message.replace(/\s*\{[\s\S]*$/, "").trim() || message
  const step = nextStep(status, `${payload.code} ${summary} ${message}`, payload.code)
  return {
    summary,
    next: step.next,
    detail: rawError || (message.includes("{") ? message.slice(message.indexOf("{")) : ""),
    action: step.action,
  }
}
