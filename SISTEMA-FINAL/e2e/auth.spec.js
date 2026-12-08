import { test, expect } from '@playwright/test'
import { credenciaisE2E } from './helpers/env.js'

test.describe('Autenticação, identidade e navegação', () => {
  test('abre a aplicação com identidade SENAI', async ({ page }) => {
    await page.goto('/login')
    await expect(page).toHaveTitle(/SENAI/i)
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
    await expect(page.getByText(/matrícula/i).first()).toBeVisible()
  })

  test('login admin, módulos, tema e logout', async ({ page }) => {
    const { adminMatricula, adminSenha } = credenciaisE2E()
    await page.goto('/login')
    await page.getByLabel('Matrícula').fill(adminMatricula)
    await page.getByLabel('Senha', { exact: true }).fill(adminSenha)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('link', { name: 'Painel' })).toBeVisible()

    for (const nome of ['Veículos', 'Reservas', 'Aprovações', 'Usuários', 'Relatórios', 'Auditoria']) {
      await page.getByRole('link', { name: nome }).first().click()
      await expect(page.locator('main, .page, .content').first()).toBeVisible()
    }

    const tema = page.getByRole('button', { name: /tema/i })
    const antes = await tema.getAttribute('aria-label') || await tema.textContent()
    await tema.click()
    const depois = await tema.getAttribute('aria-label') || await tema.textContent()
    expect(depois).not.toEqual(antes)

    await page.getByRole('button', { name: /sair/i }).click()
    await expect(page).toHaveURL(/login/)
    await page.goto('/reservas')
    await expect(page).toHaveURL(/login/)
  })

  test('usuário sem autenticação não acessa área protegida', async ({ page }) => {
    await page.goto('/usuarios')
    await expect(page).toHaveURL(/login/)
  })
})
