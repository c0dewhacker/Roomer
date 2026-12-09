import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'

process.env.SESSION_SECRET ??= 'b2f9a4c18d7e3f506a1b92c8d4e7f305'
process.env.ROOMER_ENCRYPTION_KEY ??= 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'

const { prisma } = await import('../../src/lib/prisma.js')
const { reserveLoginAttempt, clearFailedLogins } = await import('../../src/lib/login-throttle.js')
const { DatabaseAuthnRequestCache } = await import('../../src/lib/saml.js')

test.after(async () => { await prisma.$disconnect() })

test('account throttle counts concurrent attempts across callers', async () => {
  const email = `${randomUUID()}@example.test`
  try {
    const results = await Promise.all(Array.from({ length: 12 }, () => reserveLoginAttempt(email)))
    assert.equal(results.filter(Boolean).length, 2)
    await clearFailedLogins(email)
    assert.equal(await reserveLoginAttempt(email), false)
  } finally {
    await clearFailedLogins(email)
  }
})

test('SAML request IDs are shared and consumed once', async () => {
  const key = randomUUID()
  const first = new DatabaseAuthnRequestCache()
  const second = new DatabaseAuthnRequestCache()
  await first.saveAsync(key, 'request-id')
  assert.equal(await second.getAsync(key), 'request-id')
  const removed = await Promise.all([first.consumeAsync(key), second.consumeAsync(key)])
  assert.deepEqual(removed.sort(), [null, 'request-id'].sort())
  assert.equal(await first.getAsync(key), null)
})
