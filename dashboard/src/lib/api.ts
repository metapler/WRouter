export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export type AuthStatus = {
  valid: boolean
  email: string | null
  plan: string | null
  error: string | null
  tokenPreview: string
  cfClearanceConfigured: boolean
}

export type KeysStatus = {
  bridgeTokenPreview: string
}

export type UsagePayload = {
  usage?: {
    todayRequests?: number
    totalRequests?: number
    totalTokens?: number
    totalCost?: number
  }
  activity?: { weekTokens?: number }
  credits?: { balanceUsd?: number }
  limits?: { maxRpm?: number; weeklyResetAt?: string }
}

export type Provider = {
  id: string
  name: string
  baseUrl: string
  apiKey: string
  apiKeyPreview: string
  hasApiKey: boolean
  models: string[]
}

export type ModelInfo = {
  id: string
  name?: string
  owned_by?: string
}

let token = sessionStorage.getItem("kwb_token") || ""
let onUnauthorized: (() => void) | null = null

export function getToken() {
  return token
}

export function setToken(next: string) {
  token = next
  if (next) sessionStorage.setItem("kwb_token", next)
  else sessionStorage.removeItem("kwb_token")
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

export async function api<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...opts,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  })
  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  if (res.status === 401) {
    onUnauthorized?.()
    throw new ApiError("API key is wrong or was rotated. Enter the latest key.", 401)
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "message" in data && typeof data.message === "string"
        ? data.message
        : `HTTP ${res.status}`
    throw new ApiError(message, res.status)
  }
  return data as T
}

export function formatNumber(value: unknown) {
  return typeof value === "number" ? value.toLocaleString("en-US") : "-"
}
