export function bridgeBaseUrl() {
  const { protocol, hostname, port } = window.location
  if (port === "5173" || port === "4173") return "http://127.0.0.1:2678/v1"
  return `${protocol}//${hostname}${port ? `:${port}` : ""}/v1`
}
