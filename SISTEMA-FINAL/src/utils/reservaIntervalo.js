/**
 * Utilitários de intervalo de reserva (modalidade horário / turno / pernoite).
 * Regras alinhadas ao SENAI original (validar_pernoite / validar_intervalo_dias).
 */

export const TURNOS = [
  { value: 'manha', label: 'Manhã (06:00 – 12:00)', inicio: '06:00', fim: '12:00' },
  { value: 'tarde', label: 'Tarde (12:00 – 18:00)', inicio: '12:00', fim: '18:00' },
  { value: 'noite', label: 'Noite (18:00 – 22:00)', inicio: '18:00', fim: '22:00' },
]

export function montarISO(data, hora) {
  if (!data || !hora) return ''
  return `${data}T${hora}:00`
}

/**
 * Calcula data_inicio/data_fim a partir do formulário.
 * Com pernoite, a data de término pode ser posterior à de início.
 */
export function intervaloReserva({
  modalidade = 'horario',
  data,
  data_fim,
  hora_inicio,
  hora_fim,
  turno,
  pernoite = false,
}) {
  if (modalidade === 'turno') {
    const t = TURNOS.find((x) => x.value === turno)
    if (!t || !data) return null
    return {
      data_inicio: montarISO(data, t.inicio),
      data_fim: montarISO(data, t.fim),
    }
  }
  const diaFim = pernoite ? (data_fim || data) : data
  return {
    data_inicio: montarISO(data, hora_inicio),
    data_fim: montarISO(diaFim, hora_fim),
  }
}

/** Texto legível do período ocupado pelo veículo. */
export function resumoPeriodo(intervalo, { pernoite = false, unidade = '' } = {}) {
  if (!intervalo?.data_inicio || !intervalo?.data_fim) return ''
  const fmt = (iso) => {
    const [d, h] = iso.split('T')
    const [, m, day] = d.split('-')
    return `${day}/${m} ${h.slice(0, 5)}`
  }
  const base = `Retirada ${fmt(intervalo.data_inicio)} → Devolução ${fmt(intervalo.data_fim)}`
  if (!pernoite) return base
  const onde = unidade?.trim() ? ` · Pernoite em ${unidade.trim()}` : ' · Com pernoite'
  return `${base}${onde}`
}

export function exigePernoiteParaDatas(dataInicio, dataFim) {
  if (!dataInicio || !dataFim) return false
  return dataInicio !== dataFim
}
