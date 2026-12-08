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

test.describe.serial('Destinos administráveis', () => {
  let fixture
  let api
  let destinoCriadoId
  let destinoNome
  let reservaId

  test.beforeAll(async () => {
    limparE2E()
    fixture = seedE2E()
    api = await apiContext()
    destinoNome = `E2EFX Destino Admin ${Date.now()}`
  })

  test.afterAll(async () => {
    try { limparE2E() } catch { /* best-effort */ }
    await api?.dispose()
  })

  test('administrador cadastra destino', async ({ page }) => {
    const { adminMatricula, adminSenha } = credenciaisE2E()
    await page.goto('/login')
    await page.getByLabel('Matrícula').fill(adminMatricula)
    await page.getByLabel('Senha', { exact: true }).fill(adminSenha)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/$/)

    await page.getByRole('link', { name: 'Destinos' }).first().click()
    await expect(page).toHaveURL(/destinos/)
    await page.getByTestId('btn-novo-destino').click()
    await page.getByTestId('campo-nome-destino').fill(destinoNome)
    await page.getByTestId('form-destino').getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText(destinoNome).first()).toBeVisible()

    const admin = await loginApi(api, adminMatricula, adminSenha)
    const lista = await api.get('/api/reservas/destinos/?ativo=true', {
      headers: authHeaders(admin),
    })
    expect(lista.ok()).toBeTruthy()
    const itens = (await lista.json()).results || (await lista.json())
    const criado = (Array.isArray(itens) ? itens : []).find((d) => d.nome === destinoNome)
    expect(criado?.id).toBeTruthy()
    destinoCriadoId = criado.id
  })

  test('usuário solicita reserva com destino cadastrado', async ({ page }) => {
    expect(destinoCriadoId).toBeTruthy()
    await page.goto('/login')
    await page.getByLabel('Matrícula').fill(fixture.matricula)
    await page.getByLabel('Senha', { exact: true }).fill(fixture.senha)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/$/)

    await page.getByRole('link', { name: /Veículos|Frota/i }).first().click()
    await page.getByRole('button', { name: 'Reservar' }).first().click()
    await expect(page.getByTestId('campo-destino')).toBeVisible()
    await page.getByTestId('campo-destino').selectOption({ value: String(destinoCriadoId) })
    await page.getByLabel('Motivo').fill('E2EFX Reserva destino dinâmico')

    const dia = dataMaisDias(8)
    await page.getByTestId('avail-date').fill(dia)
    await expect(page.getByTestId('avail-picker').getByText('Livre').first()).toBeVisible({ timeout: 15000 })
    await page.getByRole('button', { name: /10:00 livre/i }).click()
    await page.getByRole('button', { name: /11:00 livre/i }).click()
    await page.getByRole('button', { name: /Solicitar reserva/i }).click()
    await expect(page.getByTestId('campo-destino')).toHaveCount(0, { timeout: 15000 })

    const op = await loginApi(api, fixture.matricula, fixture.senha)
    const lista = await api.get('/api/reservas/?page_size=50', { headers: authHeaders(op) })
    const reservas = (await lista.json()).results || []
    const criada = reservas.find((r) => (
      (r.motivo || '').toUpperCase().includes('E2EFX RESERVA DESTINO DINÂMICO')
      || (r.motivo || '').toUpperCase().includes('E2EFX RESERVA DESTINO DINAMICO')
    ))
    expect(criada?.id).toBeTruthy()
    expect(criada?.destino_id).toBe(destinoCriadoId)
    expect((criada?.destino || '').toUpperCase()).toContain('E2EFX DESTINO ADMIN')
    reservaId = criada.id
  })

  test('desativar remove opção nova e preserva reserva anterior', async ({ page }) => {
    expect(destinoCriadoId).toBeTruthy()
    expect(reservaId).toBeTruthy()
    const { adminMatricula, adminSenha } = credenciaisE2E()
    const admin = await loginApi(api, adminMatricula, adminSenha)
    const hAdm = authHeaders(admin)

    const desativar = await api.patch(`/api/reservas/destinos/${destinoCriadoId}/`, {
      headers: hAdm,
      data: { ativo: false },
    })
    expect(desativar.ok()).toBeTruthy()

    const ativos = await api.get('/api/reservas/destinos/?ativo=true', { headers: hAdm })
    const listaAtivos = (await ativos.json()).results || (await ativos.json())
    expect((Array.isArray(listaAtivos) ? listaAtivos : []).some((d) => d.id === destinoCriadoId)).toBeFalsy()

    const dia = dataMaisDias(9)
    const nova = await criarReserva(
      api,
      authHeaders(await loginApi(api, fixture.matricula, fixture.senha)),
      fixture.veiculo_id,
      `${dia}T13:00:00`,
      `${dia}T14:00:00`,
      'E2EFX deve falhar destino inativo',
      destinoCriadoId,
    )
    expect(nova.status).toBe(400)

    const detalhe = await api.get(`/api/reservas/${reservaId}/`, { headers: hAdm })
    expect(detalhe.ok()).toBeTruthy()
    const body = await detalhe.json()
    expect(body.destino_id).toBe(destinoCriadoId)
    expect((body.destino || '').toUpperCase()).toContain('E2EFX DESTINO ADMIN')

    await page.goto('/login')
    await page.getByLabel('Matrícula').fill(fixture.matricula)
    await page.getByLabel('Senha', { exact: true }).fill(fixture.senha)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByRole('link', { name: /Veículos|Frota/i }).first().click()
    await page.getByRole('button', { name: 'Reservar' }).first().click()
    const options = page.getByTestId('campo-destino').locator('option')
    const labels = await options.allTextContents()
    expect(labels.some((l) => l.includes(destinoNome))).toBeFalsy()
  })
})
