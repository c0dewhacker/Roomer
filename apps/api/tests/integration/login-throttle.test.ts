import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import bcryptjs from 'bcryptjs'

process.env.ROOMER_SESSION_SECRET ??= 'b2f9a4c18d7e3f506a1b92c8d4e7f305'
process.env.ROOMER_ENCRYPTION_KEY ??= 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'

const { buildApp } = await import('../../src/app.js')
const { prisma } = await import('../../src/lib/prisma.js')
const { MAX_IP_FAILURES, recordFailedIpLogin } = await import('../../src/lib/login-throttle.js')

const app = await buildApp()
test.after(async () => { await app.close(); await prisma.$disconnect() })

test('successful sign-ins never lock out an office, but failed ones are limited per address', async () => {
  const suffix = randomUUID()
  const passwordHash = bcryptjs.hashSync('correct-password', 4)
  const users = await Promise.all(Array.from({ length: 25 }, (_, i) =>
    prisma.user.create({ data: { email: `login-${i}-${suffix}@example.test`, displayName: `User ${i}`, passwordHash } }),
  ))
  const login = (email: string, password: string, remoteAddress: string) =>
    app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress, payload: { email, password } })

  try {
    // More people than either of the old per-address limits (10 and 20).
    for (const user of users) {
      const res = await login(user.email, 'correct-password', '203.0.113.10')
      assert.equal(res.statusCode, 200, res.body)
    }

    const wrong = await login(users[0].email, 'wrong-password', '203.0.113.20')
    assert.equal(wrong.statusCode, 401)
    for (let i = 1; i < MAX_IP_FAILURES; i++) await recordFailedIpLogin('203.0.113.20')
    const blocked = await login(users[1].email, 'correct-password', '203.0.113.20')
    assert.equal(blocked.statusCode, 429)
    assert.equal(blocked.json().error.code, 'IP_LOGIN_THROTTLED')
    assert.equal((await login(users[1].email, 'correct-password', '203.0.113.10')).statusCode, 200)
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } })
    await prisma.loginThrottle.deleteMany()
  }
})
