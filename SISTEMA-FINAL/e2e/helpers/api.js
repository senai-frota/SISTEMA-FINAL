import { request as pwRequest } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { credenciaisE2E } from './env.js'

const ROOT = new URL('../../..', import.meta.url).pathname

export function seedE2E() {
  const out = execFileSync(
    'docker',
    ['compose', '-f', 'compose.yaml', 'exec', '-T', 'backend', 'python', 'manage.py', 'e2e_preparar', '--json'],
    { cwd: ROOT, encoding: 'utf8' },
  )
  const line = out.trim().split('\n').filter(Boolean).at(-1)
  return JSON.parse(line)
}

export function limparE2E() {
  execFileSync(
    'docker',
    ['compose', '-f', 'compose.yaml', 'exec', '-T', 'backend', 'python', 'manage.py', 'e2e_preparar', '--limpar'],
    { cwd: ROOT, encoding: 'utf8' },
  )
}

export async function apiContext() {
  const { baseURL } = credenciaisE2E()
  return pwRequest.newContext({ baseURL, extraHTTPHeaders: { Accept: 'application/json' } })
}

export async function loginApi(api, matricula, password) {
  const resp = await api.post('/api/usuarios/login/', {
    data: { matricula, password },
  })
  if (!resp.ok()) {
    throw new Error(`Login API falhou (${resp.status()}): ${await resp.text()}`)
  }
  return resp.json()
}

export function authHeaders(tokens) {
  return { Authorization: `Bearer ${tokens.access}` }
}

export async function criarReserva(api, headers, veiculoId, inicioISO, fimISO, motivo = 'E2EFX Reserva', destinoId) {
  if (destinoId == null) {
    throw new Error('criarReserva exige destinoId do catálogo.')
  }
  const resp = await api.post('/api/reservas/', {
    headers,
    data: {
      veiculo: veiculoId,
      modalidade: 'horario',
      data_inicio: inicioISO,
      data_fim: fimISO,
      motivo,
      destino_id: destinoId,
      passageiros: 1,
    },
  })
  return { status: resp.status(), body: await resp.json() }
}
