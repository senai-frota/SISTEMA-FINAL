function exigir(nome) {
  const valor = (process.env[nome] || '').trim()
  if (!valor) {
    throw new Error(
      `Variável ${nome} ausente. Copie SISTEMA-FINAL/.env.e2e.example para .env.e2e e preencha.`,
    )
  }
  return valor
}

export function credenciaisE2E() {
  return {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1',
    adminMatricula: exigir('E2E_ADMIN_MATRICULA'),
    adminSenha: exigir('E2E_ADMIN_SENHA'),
    // Usuário operacional opcional; se ausente, o teste cria via API admin.
    userMatricula: (process.env.E2E_USER_MATRICULA || '').trim(),
    userSenha: (process.env.E2E_USER_SENHA || '').trim(),
  }
}
