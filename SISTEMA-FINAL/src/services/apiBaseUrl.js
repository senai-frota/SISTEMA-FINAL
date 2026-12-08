/**
 * Resolve a URL base da API conforme o ambiente de execução.
 *
 * Prioridade:
 * 1. VITE_API_URL (Compose/produção: `/api` — mesma origem do Nginx)
 * 2. Frontend de desenvolvimento (Vite :5173 / CRA :3000) → backend :8000
 * 3. Qualquer outro host/porta (Nginx, IP LAN, domínio) → `/api` relativa
 */
export function resolveApiBaseUrl(env = import.meta.env, location = globalThis.window?.location) {
  const fromEnv = String(env?.VITE_API_URL || '').trim()
  if (fromEnv) {
    return fromEnv.replace(/\/$/, '')
  }

  if (!location) {
    return '/api'
  }

  const { protocol, hostname, port } = location
  const isDevFrontend = port === '5173' || port === '3000'
  if (isDevFrontend) {
    return `${protocol}//${hostname}:8000/api`
  }

  return '/api'
}
