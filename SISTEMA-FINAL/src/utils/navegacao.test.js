import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { destinoInternoSeguro } from './navegacao.js'

describe('destinoInternoSeguro', () => {
  it('aceita caminhos internos relativos à origem', () => {
    assert.equal(destinoInternoSeguro('/'), '/')
    assert.equal(destinoInternoSeguro('/reservas'), '/reservas')
    assert.equal(destinoInternoSeguro('/usuarios?ativo=false'), '/usuarios?ativo=false')
  })

  it('bloqueia open redirect por URL absoluta e protocol-relative', () => {
    assert.equal(destinoInternoSeguro('https://evil.example/phish'), '/')
    assert.equal(destinoInternoSeguro('http://evil.example'), '/')
    assert.equal(destinoInternoSeguro('//evil.example'), '/')
    assert.equal(destinoInternoSeguro('javascript:alert(1)'), '/')
  })

  it('bloqueia backslash e caracteres de controle (bypass CVE-2025-68470)', () => {
    assert.equal(destinoInternoSeguro('/\\evil.example'), '/')
    assert.equal(destinoInternoSeguro('\\evil.example'), '/')
    assert.equal(destinoInternoSeguro('/\tevil'), '/')
    assert.equal(destinoInternoSeguro('/\nevil'), '/')
  })

  it('rejeita caminhos sem barra inicial', () => {
    assert.equal(destinoInternoSeguro('reservas'), '/')
    assert.equal(destinoInternoSeguro(''), '/')
    assert.equal(destinoInternoSeguro(null, '/login'), '/login')
  })
})
