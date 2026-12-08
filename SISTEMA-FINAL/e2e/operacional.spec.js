import { test, expect } from '@playwright/test'
import {
  apiContext,
  authHeaders,
  criarReserva,
  limparE2E,
  loginApi,
  seedE2E,
} from './helpers/api.js'
import { credenciaisE2E } from './helpers/env.js'

test.describe.serial('Fluxo operacional E2E', () => {
  let fixture
  let api

  test.beforeAll(async () => {
    limparE2E()
    fixture = seedE2E()
    api = await apiContext()
  })

  test.afterAll(async () => {
    try { limparE2E() } catch { /* best-effort */ }
    await api?.dispose()
  })

  test('reserva, conflito, aprovação, negação e auditoria', async () => {
    const op = await loginApi(api, fixture.matricula, fixture.senha)
    const hOp = authHeaders(op)

    const inicio = new Date()
    inicio.setDate(inicio.getDate() + 5)
    inicio.setHours(10, 0, 0, 0)
    const fim = new Date(inicio)
    fim.setHours(12, 0, 0, 0)

    const r1 = await criarReserva(api, hOp, fixture.veiculo_id, inicio.toISOString(), fim.toISOString(), 'E2EFX Reserva', fixture.destino_id)
    expect(r1.status).toBe(201)
    expect(r1.body.id).toBeTruthy()
    expect(r1.body.status).toBe('pendente')

    // Pendentes podem coexistir no mesmo intervalo
    const rDup = await criarReserva(
      api, hOp, fixture.veiculo_id, inicio.toISOString(), fim.toISOString(), 'E2EFX Segunda pendente', fixture.destino_id,
    )
    expect(rDup.status).toBe(201)

    const { adminMatricula, adminSenha } = credenciaisE2E()
    const admin = await loginApi(api, adminMatricula, adminSenha)
    const hAdm = authHeaders(admin)

    const dispAntes = await api.get(
      `/api/reservas/disponibilidade/?veiculo=${fixture.veiculo_id}&data_inicio=${encodeURIComponent(inicio.toISOString())}&data_fim=${encodeURIComponent(fim.toISOString())}`,
      { headers: hAdm },
    )
    expect(dispAntes.ok()).toBeTruthy()
    expect((await dispAntes.json()).conflito_horario).toBeFalsy()

    const aprovar = await api.patch(`/api/reservas/${r1.body.id}/aprovar/`, {
      headers: hAdm,
      data: { status: 'aprovada' },
    })
    expect(aprovar.ok()).toBeTruthy()
    expect((await aprovar.json()).status).toBe('aprovada')

    const disp = await api.get(
      `/api/reservas/disponibilidade/?veiculo=${fixture.veiculo_id}&data_inicio=${encodeURIComponent(inicio.toISOString())}&data_fim=${encodeURIComponent(fim.toISOString())}`,
      { headers: hAdm },
    )
    expect(disp.ok()).toBeTruthy()
    const dispBody = await disp.json()
    expect(dispBody.conflito_horario).toBeTruthy()

    // Segunda pendente não pode ser aprovada após ocupação confirmada
    const aprovarDup = await api.patch(`/api/reservas/${rDup.body.id}/aprovar/`, {
      headers: hAdm,
      data: { status: 'aprovada' },
    })
    expect(aprovarDup.status()).toBe(400)

    // Segunda reserva em outro horário → negar
    const inicio2 = new Date(inicio)
    inicio2.setDate(inicio2.getDate() + 1)
    const fim2 = new Date(inicio2)
    fim2.setHours(12, 0, 0, 0)
    const r2 = await criarReserva(api, hOp, fixture.veiculo_id, inicio2.toISOString(), fim2.toISOString(), 'E2EFX Negar', fixture.destino_id)
    expect(r2.status).toBe(201)
    const negar = await api.patch(`/api/reservas/${r2.body.id}/aprovar/`, {
      headers: hAdm,
      data: { status: 'negada', observacao_admin: 'E2EFX justificativa de teste' },
    })
    expect(negar.ok()).toBeTruthy()

    // Vistoria desktop deve falhar (somente mobile)
    const vist = await api.post('/api/vistorias/registrar/', {
      headers: {
        ...hOp,
        'X-Client-Form-Factor': 'desktop',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0',
      },
      multipart: {
        reserva: String(r1.body.id),
        tipo: 'checkin',
        unidade: 'sul',
      },
    })
    expect(vist.status()).toBe(400)

    // PATCH vistoria inexistente / imutabilidade: detalhe 404/405
    const patch = await api.patch('/api/vistorias/1/', { headers: hAdm, data: { observacao: 'x' } })
    expect([404, 405]).toContain(patch.status())

    const aud = await api.get('/api/auditoria/acoes/?page_size=20', { headers: hAdm })
    expect(aud.ok()).toBeTruthy()
    const integ = await api.get('/api/auditoria/integridade/', { headers: hAdm })
    expect(integ.ok()).toBeTruthy()
  })

  test('operador autentica na UI e vê reservas', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Matrícula').fill(fixture.matricula)
    await page.getByLabel('Senha', { exact: true }).fill(fixture.senha)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/$/)
    await page.getByRole('link', { name: /Reservas/i }).first().click()
    await expect(page).toHaveURL(/reservas/)
    await expect(page.getByText(/E2EFX|pendente|aprovada|negada/i).first()).toBeVisible()
  })
})
