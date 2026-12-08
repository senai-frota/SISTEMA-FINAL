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

test.describe.serial('Pernoite institucional', () => {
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

  test('fluxo completo: criar, conflito, aprovar e auditar pernoite', async () => {
    const op = await loginApi(api, fixture.matricula, fixture.senha)
    const hOp = authHeaders(op)

    const saida = new Date()
    saida.setDate(saida.getDate() + 4)
    saida.setHours(18, 0, 0, 0)
    const retorno = new Date(saida)
    retorno.setDate(retorno.getDate() + 1)
    retorno.setHours(10, 0, 0, 0)

    const criada = await api.post('/api/reservas/', {
      headers: hOp,
      data: {
        veiculo: fixture.veiculo_id,
        modalidade: 'horario',
        data_inicio: saida.toISOString(),
        data_fim: retorno.toISOString(),
        motivo: 'E2EFX Missão com pernoite',
        destino_id: fixture.destino_id,
        passageiros: 1,
        pernoite: true,
        unidade_pernoite: 'UNIDADE SUL',
      },
    })
    expect(criada.status()).toBe(201)
    const body = await criada.json()
    expect(body.pernoite).toBeTruthy()
    expect(body.unidade_pernoite).toBe('UNIDADE SUL')
    expect(body.id).toBeTruthy()

    // Pendente de pernoite ainda não bloqueia o intervalo
    const meio = new Date(saida)
    meio.setHours(23, 0, 0, 0)
    const meioFim = new Date(meio)
    meioFim.setHours(23, 30, 0, 0)
    const pendenteMeio = await criarReserva(
      api, hOp, fixture.veiculo_id, meio.toISOString(), meioFim.toISOString(), 'E2EFX Pendente meio', fixture.destino_id,
    )
    expect(pendenteMeio.status).toBe(201)

    // Multidia sem flag deve falhar
    const d5 = new Date(saida)
    d5.setDate(d5.getDate() + 3)
    const d6 = new Date(d5)
    d6.setDate(d6.getDate() + 1)
    const semFlag = await api.post('/api/reservas/', {
      headers: hOp,
      data: {
        veiculo: fixture.veiculo_id,
        modalidade: 'horario',
        data_inicio: d5.toISOString(),
        data_fim: d6.toISOString(),
        motivo: 'E2EFX Sem pernoite',
        destino_id: fixture.destino_id,
        passageiros: 1,
        pernoite: false,
      },
    })
    expect(semFlag.status()).toBe(400)

    const { adminMatricula, adminSenha } = credenciaisE2E()
    const admin = await loginApi(api, adminMatricula, adminSenha)
    const hAdm = authHeaders(admin)

    const dispAntes = await api.get(
      `/api/reservas/disponibilidade/?veiculo=${fixture.veiculo_id}` +
      `&data_inicio=${encodeURIComponent(saida.toISOString())}` +
      `&data_fim=${encodeURIComponent(retorno.toISOString())}`,
      { headers: hAdm },
    )
    expect(dispAntes.ok()).toBeTruthy()
    expect((await dispAntes.json()).conflito_horario).toBeFalsy()

    const aprovar = await api.patch(`/api/reservas/${body.id}/aprovar/`, {
      headers: hAdm,
      data: { status: 'aprovada' },
    })
    expect(aprovar.ok()).toBeTruthy()
    expect((await aprovar.json()).status).toBe('aprovada')

    const disp = await api.get(
      `/api/reservas/disponibilidade/?veiculo=${fixture.veiculo_id}` +
      `&data_inicio=${encodeURIComponent(saida.toISOString())}` +
      `&data_fim=${encodeURIComponent(retorno.toISOString())}`,
      { headers: hAdm },
    )
    expect(disp.ok()).toBeTruthy()
    expect((await disp.json()).conflito_horario).toBeTruthy()

    const conflitoApos = await criarReserva(
      api, hOp, fixture.veiculo_id, meio.toISOString(), meioFim.toISOString(), 'E2EFX Conflito pernoite', fixture.destino_id,
    )
    expect(conflitoApos.status).toBe(400)

    const lista = await api.get('/api/reservas/?page_size=50', { headers: hAdm })
    expect(lista.ok()).toBeTruthy()
    const itens = (await lista.json()).results || []
    const alvo = itens.find((r) => r.id === body.id)
    expect(alvo?.pernoite).toBeTruthy()

    const aud = await api.get('/api/auditoria/acoes/?page_size=30', { headers: hAdm })
    expect(aud.ok()).toBeTruthy()
  })

  test('operador vê pernoite no painel após login', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Matrícula').fill(fixture.matricula)
    await page.getByLabel('Senha', { exact: true }).fill(fixture.senha)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/$/)
    await page.getByRole('link', { name: /Reservas/i }).first().click()
    await expect(page.getByText(/Pernoite/i).first()).toBeVisible()
  })
})
