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

function dataMaisDias(dias) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

test.describe.serial('Destino obrigatório e calendário de disponibilidade', () => {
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

  test('API rejeita reserva sem destino e agenda marca ocupados', async () => {
    const op = await loginApi(api, fixture.matricula, fixture.senha)
    const hOp = authHeaders(op)
    const dia = dataMaisDias(6)
    const inicio = `${dia}T14:00:00`
    const fim = `${dia}T16:00:00`

    const semDestino = await api.post('/api/reservas/', {
      headers: hOp,
      data: {
        veiculo: fixture.veiculo_id,
        modalidade: 'horario',
        data_inicio: inicio,
        data_fim: fim,
        motivo: 'E2EFX SEM DESTINO',
        passageiros: 1,
      },
    })
    expect(semDestino.status()).toBe(400)
    const bodySem = await semDestino.json()
    expect(JSON.stringify(bodySem)).toMatch(/destino/i)

    const r1 = await criarReserva(api, hOp, fixture.veiculo_id, inicio, fim, 'E2EFX Agenda', fixture.destino_id)
    expect(r1.status).toBe(201)

    const agendaPendente = await api.get(
      `/api/reservas/agenda/?veiculo=${fixture.veiculo_id}&data=${dia}`,
      { headers: hOp },
    )
    expect(agendaPendente.ok()).toBeTruthy()
    const slotsPend = (await agendaPendente.json()).dias[0].slots
    expect(slotsPend.find((s) => s.hora === '14:00').estado).toBe('livre')

    const { adminMatricula, adminSenha } = credenciaisE2E()
    const admin = await loginApi(api, adminMatricula, adminSenha)
    const hAdm = authHeaders(admin)
    const aprovar = await api.patch(`/api/reservas/${r1.body.id}/aprovar/`, {
      headers: hAdm,
      data: { status: 'aprovada' },
    })
    expect(aprovar.ok()).toBeTruthy()

    const agenda = await api.get(
      `/api/reservas/agenda/?veiculo=${fixture.veiculo_id}&data=${dia}`,
      { headers: hOp },
    )
    expect(agenda.ok()).toBeTruthy()
    const agendaBody = await agenda.json()
    const slots = agendaBody.dias[0].slots
    const ocupados = slots.filter((s) => s.estado === 'ocupado').map((s) => s.hora)
    const livres = slots.filter((s) => s.estado === 'livre').map((s) => s.hora)
    expect(ocupados).toContain('14:00')
    expect(ocupados).toContain('15:30')
    expect(livres).toContain('09:00')
    expect(livres).toContain('16:00')
    expect(JSON.stringify(agendaBody)).not.toMatch(new RegExp(fixture.matricula))
  })

  test('UI exige destino, exibe agenda e cria reserva em horário livre', async ({ page }) => {
    const dia = dataMaisDias(7)

    await page.goto('/login')
    await page.getByLabel('Matrícula').fill(fixture.matricula)
    await page.getByLabel('Senha', { exact: true }).fill(fixture.senha)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/$/)

    await page.getByRole('link', { name: /Veículos|Frota/i }).first().click()
    await expect(page).toHaveURL(/veiculos/)

    await page.getByRole('button', { name: 'Reservar' }).first().click()
    await expect(page.getByTestId('campo-destino')).toBeVisible()
    await expect(page.getByTestId('avail-picker')).toBeVisible()

    // Sem destino: bloqueia submissão
    await page.getByLabel('Motivo').fill('E2EFX UI reserva')
    await page.getByTestId('campo-destino').selectOption({ label: 'Selecione o destino' })
    await page.getByRole('button', { name: /Solicitar reserva/i }).click()
    const destinoInput = page.getByTestId('campo-destino')
    const validity = await destinoInput.evaluate((el) => el.validationMessage)
    expect(validity.length).toBeGreaterThan(0)

    await page.getByTestId('campo-destino').selectOption({ value: String(fixture.destino_id) })
    await page.getByTestId('avail-date').fill(dia)
    await expect(page.getByTestId('avail-picker').getByText('Livre').first()).toBeVisible({ timeout: 15000 })

    // Seleciona intervalo livre 08:00 → 09:00
    await page.getByRole('button', { name: /08:00 livre/i }).click()
    await page.getByRole('button', { name: /09:00 livre/i }).click()
    await expect(page.getByTestId('resumo-periodo')).toBeVisible()

    await page.getByRole('button', { name: /Solicitar reserva/i }).click()
    await expect(page.getByTestId('campo-destino')).toHaveCount(0, { timeout: 15000 })

    const op = await loginApi(api, fixture.matricula, fixture.senha)
    const hOp = authHeaders(op)

    // Pendente ainda deixa o horário livre
    const agendaLivre = await api.get(
      `/api/reservas/agenda/?veiculo=${fixture.veiculo_id}&data=${dia}`,
      { headers: hOp },
    )
    const slotsLivre = (await agendaLivre.json()).dias[0].slots
    expect(slotsLivre.find((s) => s.hora === '08:00').estado).toBe('livre')

    // Segunda pendente no mesmo horário é permitida
    const segunda = await criarReserva(
      api,
      hOp,
      fixture.veiculo_id,
      `${dia}T08:00:00`,
      `${dia}T09:00:00`,
      'E2EFX Segunda pendente UI',
      fixture.destino_id,
    )
    expect(segunda.status).toBe(201)

    const { adminMatricula, adminSenha } = credenciaisE2E()
    const admin = await loginApi(api, adminMatricula, adminSenha)
    const hAdm = authHeaders(admin)
    const lista = await api.get('/api/reservas/?page_size=50', { headers: hOp })
    const reservas = (await lista.json()).results || []
    const criadaUi = reservas.find((r) => (
      r.destino_id === fixture.destino_id
      && (r.motivo || '').toUpperCase().includes('E2EFX UI RESERVA')
    ))
    expect(criadaUi?.id).toBeTruthy()

    const aprovar = await api.patch(`/api/reservas/${criadaUi.id}/aprovar/`, {
      headers: hAdm,
      data: { status: 'aprovada' },
    })
    expect(aprovar.ok()).toBeTruthy()

    const agenda = await api.get(
      `/api/reservas/agenda/?veiculo=${fixture.veiculo_id}&data=${dia}`,
      { headers: hOp },
    )
    const body = await agenda.json()
    const slots = body.dias[0].slots
    expect(slots.find((s) => s.hora === '08:00').estado).toBe('ocupado')
    expect(slots.find((s) => s.hora === '10:00').estado).toBe('livre')

    const conflito = await criarReserva(
      api,
      hOp,
      fixture.veiculo_id,
      `${dia}T08:00:00`,
      `${dia}T09:00:00`,
      'E2EFX Conflito UI',
      fixture.destino_id,
    )
    expect(conflito.status).toBe(400)

    await page.getByRole('link', { name: /Reservas/i }).first().click()
    await expect(page.getByText(/E2EFX Destino|E2EFX UI reserva/i).first()).toBeVisible()
  })
})
