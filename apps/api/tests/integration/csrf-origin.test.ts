import assert from 'node:assert/strict'
import test from 'node:test'

process.env.ROOMER_SESSION_SECRET = 'b2f9a4c18d7e3f506a1b92c8d4e7f305'
process.env.ROOMER_ENCRYPTION_KEY = 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'
process.env.ROOMER_CORS_ORIGIN = 'http://roomer.example.test'
process.env.ROOMER_APP_URL = 'http://roomer.example.test'

const { buildApp } = await import('../../src/app.js')

test('cross-origin cookie-authenticated writes are rejected before route handlers', async () => {
  const app = await buildApp()
  try {
    const hostile = await app.inject({
      method: 'POST', url: '/api/v1/push/status',
      headers: { cookie: 'access_token=fake', origin: 'http://other.example.test' },
      payload: { endpoint: 'https://push.example.test' },
    })
    assert.equal(hostile.statusCode, 403)
    assert.equal(hostile.json().error.code, 'INVALID_ORIGIN')

    const sameOrigin = await app.inject({
      method: 'POST', url: '/api/v1/push/status',
      headers: { cookie: 'access_token=fake', origin: 'http://roomer.example.test' },
      payload: { endpoint: 'https://push.example.test' },
    })
    assert.equal(sameOrigin.statusCode, 401)
  } finally {
    await app.close()
  }
})
