import { useEffect, useMemo, useState } from 'react'
import api from '../services/api'
import Modal from './Modal'
import AvailabilityPicker from './AvailabilityPicker'
import { errosParaFormulario, textoCampo } from '../utils/erros'
import {
  intervaloReserva,
  montarISO,
  resumoPeriodo,
} from '../utils/reservaIntervalo'

function formatDateInput(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function adicionarDias(data, dias) {
  const resultado = new Date(data)
  resultado.setDate(resultado.getDate() + dias)
  return resultado
}

export default function ReservationFormModal({
  veiculo,
  onClose,
  onSaved,
  cnhBloqueada,
  cnhMensagem,
  contaBloqueada = false,
  contaMensagem = '',
}) {
  const bloqueada = cnhBloqueada || contaBloqueada
  const hoje = new Date()
  const dataMaxima = formatDateInput(adicionarDias(hoje, 14))
  const dataMinima = formatDateInput(hoje)

  const [modalidade, setModalidade] = useState('horario')
  const [form, setForm] = useState({
    data: dataMinima,
    data_fim: dataMinima,
    hora_inicio: '',
    hora_fim: '',
    turno: '',
    motivo: '',
    destino_id: '',
    passageiros: 1,
    pernoite: false,
    unidade_pernoite: '',
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [disponibilidade, setDisponibilidade] = useState(null)
  const [destinos, setDestinos] = useState([])
  const [carregandoDestinos, setCarregandoDestinos] = useState(true)

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  useEffect(() => {
    let cancelado = false
    async function carregarDestinos() {
      setCarregandoDestinos(true)
      try {
        const { data } = await api.get('/reservas/destinos/', { params: { ativo: true } })
        if (!cancelado) setDestinos(data.results ?? data)
      } catch {
        if (!cancelado) setDestinos([])
      } finally {
        if (!cancelado) setCarregandoDestinos(false)
      }
    }
    carregarDestinos()
    return () => { cancelado = true }
  }, [])

  const semDestinosAtivos = !carregandoDestinos && destinos.length === 0


  function intervaloAtual() {
    if (modalidade === 'horario' && (!form.hora_inicio || !form.hora_fim)) return null
    if (modalidade === 'turno' && !form.turno) return null
    return intervaloReserva({
      modalidade,
      data: form.data,
      data_fim: form.data_fim,
      hora_inicio: form.hora_inicio,
      hora_fim: form.hora_fim,
      turno: form.turno,
      pernoite: form.pernoite,
    })
  }

  const resumo = useMemo(
    () =>
      resumoPeriodo(intervaloAtual(), {
        pernoite: form.pernoite && modalidade === 'horario',
        unidade: form.unidade_pernoite,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      modalidade, form.data, form.data_fim, form.hora_inicio, form.hora_fim,
      form.turno, form.pernoite, form.unidade_pernoite,
    ],
  )

  useEffect(() => {
    const intervalo = intervaloAtual()
    if (!intervalo?.data_inicio || !intervalo?.data_fim) {
      setDisponibilidade(null)
      return
    }
    let cancelado = false
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get('/reservas/disponibilidade/', {
          params: {
            veiculo: veiculo.id,
            data_inicio: intervalo.data_inicio,
            data_fim: intervalo.data_fim,
          },
        })
        if (!cancelado) setDisponibilidade(data)
      } catch {
        if (!cancelado) setDisponibilidade(null)
      }
    }, 250)
    return () => {
      cancelado = true
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    modalidade, form.data, form.data_fim, form.hora_inicio, form.hora_fim,
    form.turno, form.pernoite, veiculo.id,
  ])

  function validarFormulario() {
    const novosErros = {}
    if (!form.destino_id) {
      novosErros.destino_id = [
        semDestinosAtivos
          ? 'Não há destinos ativos cadastrados. Solicite ao administrador o cadastro de um destino.'
          : 'Selecione o destino da reserva.',
      ]
    }
    if (!form.data) novosErros.data = ['Informe a data de saída.']
    if (form.data && form.data < dataMinima) {
      novosErros.data = ['A data não pode estar no passado.']
    }
    if (form.data && form.data > dataMaxima) {
      novosErros.data = ['A reserva só pode ser feita para datas de até 14 dias à frente.']
    }
    if (modalidade === 'horario') {
      if (!form.hora_inicio || !form.hora_fim) {
        novosErros.hora_fim = ['Selecione horário de saída e de retorno na agenda.']
      }
      const dataFim = form.pernoite ? form.data_fim : form.data
      if (form.pernoite) {
        if (!form.data_fim) novosErros.data_fim = ['Informe a data de retorno.']
        if (form.data_fim && form.data_fim < form.data) {
          novosErros.data_fim = ['A data de retorno deve ser igual ou posterior à de saída.']
        }
        if (form.data_fim && form.data_fim > dataMaxima) {
          novosErros.data_fim = ['A data de retorno não pode ultrapassar 14 dias à frente.']
        }
        if (!form.unidade_pernoite.trim()) {
          novosErros.unidade_pernoite = [
            'Informe a unidade onde o veículo ficará durante o pernoite.',
          ]
        }
      }
      const inicio = montarISO(form.data, form.hora_inicio)
      const fim = montarISO(dataFim, form.hora_fim)
      if (inicio && fim && fim <= inicio) {
        novosErros.hora_fim = ['O horário de retorno deve ser depois da saída.']
      }
    } else if (!form.turno) {
      novosErros.turno = ['Selecione um turno disponível.']
    }
    if (form.pernoite && modalidade === 'turno') {
      novosErros.pernoite = ['Pernoite só é permitido com horário personalizado.']
    }
    if (!form.motivo.trim()) novosErros.motivo = ['Informe o motivo da solicitação.']
    if (disponibilidade && !disponibilidade.disponivel) {
      novosErros.non_field_errors = [
        'Este intervalo acabou de ficar indisponível. Escolha outro horário.',
      ]
    }
    return novosErros
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (cnhBloqueada) {
      setErrors({ non_field_errors: [cnhMensagem || 'CNH inválida para reservas.'] })
      return
    }
    const novosErros = validarFormulario()
    if (Object.keys(novosErros).length > 0) {
      setErrors(novosErros)
      return
    }
    if (semDestinosAtivos) {
      setErrors({
        destino_id: [
          'Não há destinos ativos cadastrados. Solicite ao administrador o cadastro de um destino.',
        ],
      })
      return
    }
    setSaving(true)
    setErrors({})
    try {
      const intervalo = intervaloAtual()
      const payload =
        modalidade === 'turno'
          ? {
              veiculo: veiculo.id,
              modalidade: 'turno',
              turno: form.turno,
              data: form.data,
              motivo: form.motivo.trim(),
              destino_id: Number(form.destino_id),
              passageiros: Number(form.passageiros),
              pernoite: false,
              unidade_pernoite: null,
            }
          : {
              veiculo: veiculo.id,
              modalidade: 'horario',
              data_inicio: intervalo.data_inicio,
              data_fim: intervalo.data_fim,
              motivo: form.motivo.trim(),
              destino_id: Number(form.destino_id),
              passageiros: Number(form.passageiros),
              pernoite: !!form.pernoite,
              unidade_pernoite: form.pernoite ? form.unidade_pernoite.trim() : null,
            }
      await api.post('/reservas/', payload)
      onSaved()
    } catch (err) {
      setErrors(errosParaFormulario(err, 'Não foi possível criar a reserva. Tente novamente.'))
      // Atualiza agenda após conflito concorrente
      try {
        await api.get('/reservas/agenda/', {
          params: {
            veiculo: veiculo.id,
            data_inicio: form.data,
            data_fim: form.pernoite ? form.data_fim : form.data,
          },
        })
      } catch { /* ignore */ }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`Reservar ${veiculo.marca} ${veiculo.modelo}`} onClose={onClose} width={640}>
      <form onSubmit={handleSubmit} className="form-grid reserva-form">
        <p className="muted-note">
          Placa {veiculo.placa} · {veiculo.capacidade} lugares · {veiculo.cor}
        </p>

        {contaBloqueada && (
          <div className="form-error">
            {contaMensagem || 'Sua conta está inativa ou sem termo válido. Renove o termo antes de reservar.'}
          </div>
        )}
        {cnhBloqueada && (
          <div className="form-error">
            {cnhMensagem || 'Envie/atualize sua CNH antes de solicitar uma reserva.'}
          </div>
        )}

        <label className="field">
          <span>Destino <em className="req">*</em></span>
          <select
            value={form.destino_id}
            onChange={(e) => update('destino_id', e.target.value === '' ? '' : Number(e.target.value))}
            required
            disabled={bloqueada || carregandoDestinos || semDestinosAtivos}
            aria-required="true"
            aria-label="Destino"
            data-testid="campo-destino"
          >
            <option value="">
              {carregandoDestinos ? 'Carregando destinos…' : 'Selecione o destino'}
            </option>
            {destinos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>
          {textoCampo(errors, 'destino_id') || textoCampo(errors, 'destino') ? (
            <small className="field-error">
              {textoCampo(errors, 'destino_id') || textoCampo(errors, 'destino')}
            </small>
          ) : semDestinosAtivos ? (
            <small className="field-error">
              Nenhum destino ativo cadastrado. Peça ao administrador para cadastrar em Destinos.
            </small>
          ) : (
            <small className="muted-note">Obrigatório. Escolha um destino cadastrado e ativo.</small>
          )}
        </label>

        <div className="field-row">
          <label className="field">
            <span>Modalidade</span>
            <select
              value={modalidade}
              onChange={(e) => {
                const value = e.target.value
                setModalidade(value)
                update('hora_inicio', '')
                update('hora_fim', '')
                update('turno', '')
                if (value === 'turno') {
                  update('pernoite', false)
                  update('unidade_pernoite', '')
                }
              }}
              disabled={bloqueada}
            >
              <option value="horario">Horário personalizado</option>
              <option value="turno">Turno</option>
            </select>
          </label>
          <label className="field">
            <span>Passageiros</span>
            <input
              type="number"
              min={1}
              max={veiculo.capacidade}
              value={form.passageiros}
              onChange={(e) => update('passageiros', e.target.value)}
              required
              disabled={bloqueada}
            />
          </label>
        </div>

        {modalidade === 'horario' && (
          <div className="pernoite-block">
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={form.pernoite}
                disabled={bloqueada}
                onChange={(e) => {
                  const checked = e.target.checked
                  update('pernoite', checked)
                  update('hora_inicio', '')
                  update('hora_fim', '')
                  if (!checked) {
                    update('unidade_pernoite', '')
                    update('data_fim', form.data)
                  } else if (!form.data_fim || form.data_fim < form.data) {
                    update('data_fim', form.data)
                  }
                }}
              />
              <span>Pernoite (veículo permanece fora da unidade durante a noite)</span>
            </label>
            {form.pernoite && (
              <label className="field">
                <span>Unidade do pernoite <em className="req">*</em></span>
                <input
                  value={form.unidade_pernoite}
                  onChange={(e) => update('unidade_pernoite', e.target.value)}
                  placeholder="Ex.: UNIDADE SUL"
                  required
                  disabled={bloqueada}
                />
                {textoCampo(errors, 'unidade_pernoite') && (
                  <small className="field-error">{textoCampo(errors, 'unidade_pernoite')}</small>
                )}
              </label>
            )}
          </div>
        )}
        {textoCampo(errors, 'pernoite') && (
          <small className="field-error">{textoCampo(errors, 'pernoite')}</small>
        )}

        <AvailabilityPicker
          veiculoId={veiculo.id}
          modalidade={modalidade}
          data={form.data}
          dataFim={form.data_fim}
          pernoite={form.pernoite && modalidade === 'horario'}
          horaInicio={form.hora_inicio}
          horaFim={form.hora_fim}
          turno={form.turno}
          disabled={bloqueada}
          onChangeData={(v) => {
            update('data', v)
            if (!form.pernoite || v > form.data_fim) update('data_fim', v)
            update('hora_inicio', '')
            update('hora_fim', '')
            update('turno', '')
          }}
          onChangeDataFim={(v) => {
            update('data_fim', v)
            update('hora_fim', '')
          }}
          onChangeHoras={({ hora_inicio, hora_fim }) => {
            update('hora_inicio', hora_inicio || '')
            update('hora_fim', hora_fim || '')
          }}
          onChangeTurno={(t) => update('turno', t)}
        />
        {(textoCampo(errors, 'hora_fim') || textoCampo(errors, 'turno') || textoCampo(errors, 'data')) && (
          <small className="field-error">
            {textoCampo(errors, 'hora_fim') || textoCampo(errors, 'turno') || textoCampo(errors, 'data')}
          </small>
        )}

        {resumo && (
          <p className="pernoite-resumo" data-testid="resumo-periodo">{resumo}</p>
        )}
        {disponibilidade && (
          <p className={`muted-note ${disponibilidade.disponivel ? '' : 'field-error'}`}>
            {disponibilidade.disponivel
              ? 'Intervalo livre no momento da consulta.'
              : 'Conflito: o intervalo selecionado está ocupado. Escolha outro.'}
          </p>
        )}

        <label className="field">
          <span>Motivo <em className="req">*</em></span>
          <textarea
            rows={3}
            value={form.motivo}
            onChange={(e) => update('motivo', e.target.value)}
            placeholder="Descreva o motivo da viagem"
            required
            disabled={bloqueada}
            aria-label="Motivo"
            data-testid="campo-motivo"
          />
          {textoCampo(errors, 'motivo') && (
            <small className="field-error">{textoCampo(errors, 'motivo')}</small>
          )}
        </label>

        {textoCampo(errors, 'non_field_errors') && (
          <div className="form-error">{textoCampo(errors, 'non_field_errors')}</div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={
              saving
              || bloqueada
              || carregandoDestinos
              || semDestinosAtivos
              || (disponibilidade && !disponibilidade.disponivel)
            }
          >
            {saving ? 'Enviando…' : 'Solicitar reserva'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
