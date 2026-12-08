import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { resolveApiBaseUrl } from './apiBaseUrl.js'

describe('resolveApiBaseUrl', () => {
  it('prioriza VITE_API_URL', () => {
    assert.equal(resolveApiBaseUrl({ VITE_API_URL: '/api/' }, null), '/api')
  })

  it('sem env e sem window usa /api', () => {
    assert.equal(resolveApiBaseUrl({}, null), '/api')
  })

  it('em Vite :5173 aponta para :8000 no mesmo host', () => {
    assert.equal(
      resolveApiBaseUrl({}, { protocol: 'http:', hostname: '172.16.17.210', port: '5173' }),
      'http://172.16.17.210:8000/api',
    )
  })

  it('em Nginx/IP (porta 80) usa mesma origem /api', () => {
    assert.equal(
      resolveApiBaseUrl({}, { protocol: 'http:', hostname: '172.16.17.210', port: '' }),
      '/api',
    )
  })
})
