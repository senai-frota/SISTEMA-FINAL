import { useEffect, useMemo, useState } from 'react'
import api from '../services/api'
import { TURNOS } from '../utils/reservaIntervalo'

function formatDateInput(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00`)
  d.setDate(d.getDate() + days)
  return formatDateInput(d)
}

function labelDia(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`)
  return d.toLocaleDateString('pt-BR', {
    weekday: 'short', day: '2-digit', month: 'short',
  })
}

function slotOverlaps(slot, iniHora, fimHora) {
  if (!iniHora || !fimHora) return false
  return slot.hora >= iniHora && slot.hora < fimHora
}

/**
 * Seletor visual de disponibilidade baseado em /reservas/agenda/.
 * Backend é a fonte da verdade; não inventa ocupação no cliente.
 */
export default function AvailabilityPicker({
  veiculoId,
  modalidade,
  data,
  dataFim,
  pernoite,
  horaInicio,
  horaFim,
  turno,
  onChangeData,
  onChangeDataFim,
  onChangeHoras,
  onChangeTurno,
  disabled = false,
}) {
  const [agenda, setAgenda] = useState(null)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [selStart, setSelStart] = useState(horaInicio || null)

  const dataConsultaFim = pernoite && dataFim ? dataFim : data

  useEffect(() => {
    if (!veiculoId || !data) {
      setAgenda(null)
      return
    }
    let cancelado = false
    const t = setTimeout(async () => {
      setLoading(true)
      setErro('')
      try {
        const params = { veiculo: veiculoId, data_inicio: data, data_fim: dataConsultaFim }
        const { data: body } = await api.get('/reservas/agenda/', { params })
        if (!cancelado) setAgenda(body)
      } catch {
        if (!cancelado) {
          setAgenda(null)
          setErro('Não foi possível carregar a disponibilidade.')
        }
      } finally {
        if (!cancelado) setLoading(false)
      }
    }, 200)
    return () => {
      cancelado = true
      clearTimeout(t)
    }
  }, [veiculoId, data, dataConsultaFim])

  useEffect(() => {
    setSelStart(horaInicio || null)
  }, [horaInicio, data, veiculoId])

  const diaPrincipal = agenda?.dias?.[0]
  const diaRetorno = pernoite && agenda?.dias?.length > 1
    ? agenda.dias[agenda.dias.length - 1]
    : null

  const turnosEstado = useMemo(() => {
    if (!diaPrincipal || modalidade !== 'turno') return []
    return TURNOS.map((t) => {
      const slots = diaPrincipal.slots.filter((s) => s.hora >= t.inicio && s.hora < t.fim)
      const ocupado = slots.some((s) => s.estado === 'ocupado')
      return { ...t, estado: ocupado ? 'ocupado' : 'livre' }
    })
  }, [diaPrincipal, modalidade])

  function clicarSlot(hora, diaSlots) {
    if (disabled || agenda?.veiculo_bloqueado) return
    const slot = diaSlots.find((s) => s.hora === hora)
    if (!slot || slot.estado === 'ocupado') return

    if (!selStart || (horaInicio && horaFim)) {
      setSelStart(hora)
      onChangeHoras({ hora_inicio: hora, hora_fim: '' })
      return
    }
    if (hora <= selStart) {
      setSelStart(hora)
      onChangeHoras({ hora_inicio: hora, hora_fim: '' })
      return
    }
    // Intervalo não pode conter slots ocupados
    const entre = diaSlots.filter((s) => s.hora >= selStart && s.hora < hora)
    if (entre.some((s) => s.estado === 'ocupado')) {
      setSelStart(hora)
      onChangeHoras({ hora_inicio: hora, hora_fim: '' })
      return
    }
    onChangeHoras({ hora_inicio: selStart, hora_fim: hora })
  }

  function renderSlots(diaObj, opts = {}) {
    if (!diaObj) return null
    const { isRetorno = false } = opts
    return (
      <div className="avail-slots" role="listbox" aria-label={`Horários de ${diaObj.data}`}>
        {diaObj.slots.map((slot) => {
          const ocupado = slot.estado === 'ocupado'
          let selecionado = false
          if (!isRetorno && !pernoite) {
            selecionado = slotOverlaps(slot, horaInicio, horaFim)
              || (!horaFim && slot.hora === horaInicio)
          } else if (!isRetorno && pernoite) {
            selecionado = slot.hora === horaInicio
          } else if (isRetorno && pernoite) {
            selecionado = slot.hora === horaFim
          }
          const classes = [
            'avail-slot',
            ocupado ? 'is-busy' : 'is-free',
            selecionado ? 'is-selected' : '',
          ].filter(Boolean).join(' ')
          return (
            <button
              key={`${diaObj.data}-${slot.hora}`}
              type="button"
              className={classes}
              disabled={disabled || ocupado || agenda?.veiculo_bloqueado}
              aria-pressed={selecionado}
              aria-label={`${slot.hora} ${ocupado ? 'ocupado' : 'livre'}`}
              onClick={() => {
                if (pernoite) {
                  if (isRetorno) onChangeHoras({ hora_inicio: horaInicio, hora_fim: slot.hora })
                  else onChangeHoras({ hora_inicio: slot.hora, hora_fim: horaFim || '' })
                  return
                }
                clicarSlot(slot.hora, diaObj.slots)
              }}
            >
              <span className="avail-slot-time">{slot.hora}</span>
              <span className="avail-slot-state">{ocupado ? 'Ocupado' : 'Livre'}</span>
            </button>
          )
        })}
      </div>
    )
  }

  const livres = diaPrincipal?.slots?.filter((s) => s.estado === 'livre')?.length ?? 0

  return (
    <div className="avail-picker" data-testid="avail-picker">
      <div className="avail-toolbar">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={disabled}
          onClick={() => onChangeData(addDays(data, -1))}
          aria-label="Dia anterior"
        >
          ‹
        </button>
        <div className="avail-day-label">
          <strong>{labelDia(data)}</strong>
          {pernoite && dataFim && dataFim !== data && (
            <span className="muted-note"> → {labelDia(dataFim)}</span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={disabled}
          onClick={() => {
            const prox = addDays(data, 1)
            onChangeData(prox)
            if (pernoite && dataFim && dataFim < prox) onChangeDataFim?.(prox)
          }}
          aria-label="Próximo dia"
        >
          ›
        </button>
        <input
          type="date"
          className="avail-date-input"
          value={data}
          disabled={disabled}
          onChange={(e) => onChangeData(e.target.value)}
          aria-label="Selecionar data"
          data-testid="avail-date"
        />
      </div>

      <div className="avail-legend" aria-hidden="true">
        <span><i className="avail-dot is-free" /> Livre</span>
        <span><i className="avail-dot is-busy" /> Ocupado</span>
        <span><i className="avail-dot is-selected" /> Selecionado</span>
      </div>

      {agenda?.veiculo_bloqueado && (
        <p className="field-error">Veículo indisponível ({agenda.status_veiculo}).</p>
      )}
      {loading && <p className="muted-note">Atualizando disponibilidade…</p>}
      {erro && <p className="field-error">{erro}</p>}

      {modalidade === 'turno' ? (
        <div className="avail-turnos" data-testid="avail-turnos">
          {turnosEstado.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`avail-turno ${t.estado === 'ocupado' ? 'is-busy' : 'is-free'} ${turno === t.value ? 'is-selected' : ''}`}
              disabled={disabled || t.estado === 'ocupado' || agenda?.veiculo_bloqueado}
              onClick={() => onChangeTurno(t.value)}
            >
              <strong>{t.label.split(' (')[0]}</strong>
              <span>{t.inicio} – {t.fim}</span>
              <em>{t.estado === 'ocupado' ? 'Ocupado' : 'Disponível'}</em>
            </button>
          ))}
        </div>
      ) : (
        <>
          <p className="muted-note avail-hint">
            {pernoite
              ? 'Escolha o horário de saída no primeiro dia e o de retorno no dia seguinte.'
              : 'Toque em um horário livre para início e outro posterior para o fim.'}
          </p>
          {!loading && diaPrincipal && livres === 0 && !agenda?.veiculo_bloqueado && (
            <p className="field-error" data-testid="avail-empty">
              Não há horários livres neste dia. Escolha outra data.
            </p>
          )}
          {renderSlots(diaPrincipal)}
          {pernoite && (
            <div className="avail-retorno">
              <div className="avail-toolbar">
                <label className="field">
                  <span>Data de retorno</span>
                  <input
                    type="date"
                    min={data}
                    value={dataFim || data}
                    disabled={disabled}
                    onChange={(e) => onChangeDataFim?.(e.target.value)}
                    data-testid="avail-date-fim"
                  />
                </label>
              </div>
              {renderSlots(diaRetorno || diaPrincipal, { isRetorno: true })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
