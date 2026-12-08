import { useEffect, useState } from 'react'
import api from '../services/api'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import { useFeedback } from '../context/FeedbackContext'
import { errosParaFormulario, mensagemErroApi, textoCampo } from '../utils/erros'
import { formatDateTime } from '../utils/format'

const empty = { nome: '', ativo: true }

export default function Destinos() {
  const feedback = useFeedback()
  const [itens, setItens] = useState([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [mostrarInativos, setMostrarInativos] = useState(true)
  const [formAberto, setFormAberto] = useState(false)
  const [editando, setEditando] = useState(null)
  const [form, setForm] = useState(empty)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  async function load(silencioso = false) {
    if (!silencioso) setLoading(true)
    try {
      const params = {}
      if (busca.trim()) params.q = busca.trim()
      if (!mostrarInativos) params.ativo = true
      const { data } = await api.get('/reservas/destinos/', { params })
      setItens(data.results ?? data)
    } catch (err) {
      if (!silencioso) {
        setItens([])
        feedback.erro(mensagemErroApi(err, 'Não foi possível carregar os destinos.'))
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mostrarInativos])

  function abrirCriar() {
    setEditando(null)
    setForm(empty)
    setErrors({})
    setFormAberto(true)
  }

  function abrirEditar(destino) {
    setEditando(destino)
    setForm({
      nome: destino.nome || '',
      ativo: Boolean(destino.ativo),
    })
    setErrors({})
    setFormAberto(true)
  }

  async function salvar(e) {
    e.preventDefault()
    setErrors({})
    setSaving(true)
    try {
      if (editando) {
        await api.patch(`/reservas/destinos/${editando.id}/`, form)
        feedback.sucesso('Destino atualizado.')
      } else {
        await api.post('/reservas/destinos/', form)
        feedback.sucesso('Destino cadastrado.')
      }
      setFormAberto(false)
      await load()
    } catch (err) {
      setErrors(errosParaFormulario(err, 'Não foi possível salvar o destino.'))
    } finally {
      setSaving(false)
    }
  }

  async function alternarAtivo(destino) {
    const ativar = !destino.ativo
    const ok = await feedback.confirmar({
      titulo: ativar ? 'Ativar destino' : 'Desativar destino',
      mensagem: ativar
        ? `Ativar o destino "${destino.nome}"?`
        : `Desativar "${destino.nome}"? Reservas anteriores continuam exibindo este destino; ele deixa de aparecer em novas solicitações.`,
      confirmar: ativar ? 'Ativar' : 'Desativar',
      tom: ativar ? 'primary' : 'danger',
    })
    if (!ok) return
    try {
      await api.patch(`/reservas/destinos/${destino.id}/`, { ativo: ativar })
      feedback.sucesso(ativar ? 'Destino ativado.' : 'Destino desativado.')
      await load()
    } catch (err) {
      feedback.erro(mensagemErroApi(err, 'Não foi possível alterar o status.'))
    }
  }

  const erroGeral = textoCampo(errors, 'non_field_errors') || textoCampo(errors, 'detail') || textoCampo(errors, 'ativo')

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Destinos</h1>
          <p className="muted-note">
            Locais disponíveis para solicitação de reserva. A desativação não remove o histórico das
            reservas já registradas.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={abrirCriar} data-testid="btn-novo-destino">
          Novo destino
        </button>
      </div>

      <div className="toolbar-row">
        <form
          className="search-inline"
          onSubmit={(e) => {
            e.preventDefault()
            load()
          }}
        >
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Pesquisar por nome"
            aria-label="Pesquisar destinos"
          />
          <button type="submit" className="btn btn-ghost">
            Buscar
          </button>
        </form>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={mostrarInativos}
            onChange={(e) => setMostrarInativos(e.target.checked)}
          />
          <span>Incluir inativos</span>
        </label>
      </div>

      {loading ? (
        <div className="skeleton-list" />
      ) : itens.length === 0 ? (
        <EmptyState icon="◉" title="Nenhum destino encontrado" />
      ) : (
        <>
          <div className="table-desktop-only table-scroll">
            <table className="data-table" data-testid="tabela-destinos">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Reservas</th>
                  <th>Status</th>
                  <th>Atualizado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {itens.map((d) => (
                  <tr key={d.id} className={d.ativo ? '' : 'row-inactive'}>
                    <td>
                      <strong>{d.nome}</strong>
                    </td>
                    <td>{d.reservas_count ?? 0}</td>
                    <td>
                      <span className={`chip ${d.ativo ? 'chip-disponivel' : 'chip-inativo'}`}>
                        {d.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td>{formatDateTime(d.atualizado_em)}</td>
                    <td className="table-actions">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => abrirEditar(d)}>
                        Editar
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => alternarAtivo(d)}>
                        {d.ativo ? 'Desativar' : 'Ativar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mobile-card-list">
            {itens.map((d) => (
              <article key={d.id} className={`mobile-entity-card ${d.ativo ? '' : 'row-inactive'}`}>
                <div className="mobile-entity-card-head">
                  <div>
                    <strong>{d.nome}</strong>
                    <p className="muted-note">{d.reservas_count ?? 0} reserva(s) vinculadas</p>
                  </div>
                  <span className={`chip ${d.ativo ? 'chip-disponivel' : 'chip-inativo'}`}>
                    {d.ativo ? 'Ativo' : 'Inativo'}
                  </span>
                </div>
                <div className="reservation-actions">
                  <button type="button" className="btn btn-ghost btn-touch" onClick={() => abrirEditar(d)}>
                    Editar
                  </button>
                  <button type="button" className="btn btn-ghost btn-touch" onClick={() => alternarAtivo(d)}>
                    {d.ativo ? 'Desativar' : 'Ativar'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {formAberto && (
        <Modal
          title={editando ? 'Editar destino' : 'Novo destino'}
          onClose={() => setFormAberto(false)}
          width={480}
        >
          <form className="form-grid" onSubmit={salvar} data-testid="form-destino">
            <label className="field">
              <span>Nome</span>
              <input
                value={form.nome}
                onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
                required
                maxLength={255}
                autoFocus
                data-testid="campo-nome-destino"
              />
              {textoCampo(errors, 'nome') && (
                <small className="field-error">{textoCampo(errors, 'nome')}</small>
              )}
            </label>
            {editando && (
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={form.ativo}
                  onChange={(e) => setForm((f) => ({ ...f, ativo: e.target.checked }))}
                />
                <span>Destino ativo</span>
              </label>
            )}
            {erroGeral && <div className="form-error">{erroGeral}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setFormAberto(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
