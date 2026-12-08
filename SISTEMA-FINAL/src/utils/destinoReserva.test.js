import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

/** Espelha a regra de UI: sem destino_id ou sem catálogo ativo → bloqueio. */
function validarDestinoFormulario({ destinoId, destinosAtivos }) {
  if (!destinosAtivos || destinosAtivos.length === 0) {
    return 'Não há destinos ativos cadastrados. Solicite ao administrador o cadastro de um destino.'
  }
  if (!destinoId) {
    return 'Selecione o destino da reserva.'
  }
  if (!destinosAtivos.some((d) => d.id === destinoId)) {
    return 'Selecione o destino da reserva.'
  }
  return null
}

describe('validarDestinoFormulario', () => {
  it('bloqueia quando não há destinos ativos', () => {
    const msg = validarDestinoFormulario({ destinoId: '', destinosAtivos: [] })
    assert.match(msg, /Não há destinos ativos/)
  })

  it('exige seleção quando há catálogo', () => {
    const msg = validarDestinoFormulario({
      destinoId: '',
      destinosAtivos: [{ id: 1, nome: 'Campus' }],
    })
    assert.equal(msg, 'Selecione o destino da reserva.')
  })

  it('aceita destino ativo selecionado', () => {
    const msg = validarDestinoFormulario({
      destinoId: 1,
      destinosAtivos: [{ id: 1, nome: 'Campus' }],
    })
    assert.equal(msg, null)
  })
})
