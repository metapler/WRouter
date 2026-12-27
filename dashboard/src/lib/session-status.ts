export type SessionState = "checking" | "valid" | "invalid" | "unavailable"

export function sessionState(
  auth: { valid: boolean } | null,
  pending: boolean,
): SessionState {
  if (auth) return auth.valid ? "valid" : "invalid"
  return pending ? "checking" : "unavailable"
}

export function sessionLabel(state: SessionState) {
  if (state === "valid") return "Valid"
  if (state === "invalid") return "Invalid"
  if (state === "checking") return "Checking"
  return "Unavailable"
}

export function sessionBadge(state: SessionState) {
  return sessionLabel(state)
}
