import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  intervaloReserva,
  resumoPeriodo,
  exigePernoiteParaDatas,
} from './reservaIntervalo.js'

describe('intervaloReserva', () => {
  it('monta horário no mesmo dia sem pernoite', () => {
    const i = intervaloReserva({
      modalidade: 'horario',
      data: '2026-12-10',
      hora_inicio: '08:00',
      hora_fim: '12:00',
      pernoite: false,
    })
    assert.deepEqual(i, {
      data_inicio: '2026-12-10T08:00:00',
      data_fim: '2026-12-10T12:00:00',
    })
  })

  it('atravessa meia-noite com pernoite usando data_fim', () => {
    const i = intervaloReserva({
      modalidade: 'horario',
      data: '2026-12-10',
      data_fim: '2026-12-11',
      hora_inicio: '18:00',
      hora_fim: '10:00',
      pernoite: true,
    })
    assert.deepEqual(i, {
      data_inicio: '2026-12-10T18:00:00',
      data_fim: '2026-12-11T10:00:00',
    })
  })

  it('turno permanece no mesmo dia e ignora pernoite', () => {
    const i = intervaloReserva({
      modalidade: 'turno',
      data: '2026-12-10',
      turno: 'noite',
      pernoite: true,
      data_fim: '2026-12-11',
    })
    assert.deepEqual(i, {
      data_inicio: '2026-12-10T18:00:00',
      data_fim: '2026-12-10T22:00:00',
    })
  })
})

describe('exigePernoiteParaDatas / resumoPeriodo', () => {
  it('exige pernoite quando as datas civis diferem', () => {
    assert.equal(exigePernoiteParaDatas('2026-12-10', '2026-12-11'), true)
    assert.equal(exigePernoiteParaDatas('2026-12-10', '2026-12-10'), false)
  })

  it('resume período com unidade de pernoite', () => {
    const texto = resumoPeriodo(
      { data_inicio: '2026-12-10T18:00:00', data_fim: '2026-12-11T10:00:00' },
      { pernoite: true, unidade: 'UNIDADE SUL' },
    )
    assert.match(texto, /Retirada 10\/12 18:00/)
    assert.match(texto, /Devolução 11\/12 10:00/)
    assert.match(texto, /Pernoite em UNIDADE SUL/)
  })
})
