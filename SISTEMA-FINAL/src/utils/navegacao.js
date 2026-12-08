/**
 * Sanitiza destinos de navegação interna.
 * Bloqueia open-redirect (URLs absolutas, protocol-relative, backslash, tab).
 * Destinos inválidos caem em fallback seguro (padrão: "/").
 */
export function destinoInternoSeguro(destino, fallback = '/') {
  if (destino == null) return fallback
  const bruto = String(destino).trim()
  if (!bruto) return fallback

  // Qualquer esquema, //evil, \\evil, caracteres de controle.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(bruto)) return fallback
  if (bruto.startsWith('//') || bruto.startsWith('\\\\')) return fallback
  if (!bruto.startsWith('/')) return fallback
  for (const ch of bruto) {
    const code = ch.codePointAt(0)
    if (ch === '\\' || code < 32 || code === 127) return fallback
  }

  return bruto
}

export function navegarInterno(navigate, destino, opcoes, fallback = '/') {
  navigate(destinoInternoSeguro(destino, fallback), opcoes)
}
