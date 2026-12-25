import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'

process.env.ROOMER_SESSION_SECRET = 'b2f9a4c18d7e3f506a1b92c8d4e7f305'
process.env.ROOMER_ENCRYPTION_KEY = 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'
process.env.ROOMER_CORS_ORIGIN = 'https://roomer.example.test:8443'
process.env.ROOMER_APP_URL = 'https://roomer.example.test:8443'
// As in production: TLS ends at a proxy, so the API itself sees plain http.
process.env.ROOMER_COOKIE_SECURE = 'true'

const { buildApp } = await import('../../src/app.js')
const { prisma, upsertAuthConfig } = await import('../../src/lib/prisma.js')
const { encrypt } = await import('../../src/lib/encryption.js')

const ISSUER = 'https://idp.example.test'
const REDIRECT_URI = 'https://roomer.example.test:8443/api/v1/auth/oidc/callback'
const subject = randomUUID()
const email = `${subject}@example.test`
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })

// Stand-in identity provider. Like a real one, it only redeems a code for the
// redirect URI and PKCE challenge that the authorization request was made with.
const issued = new Map<string, { nonce?: string; redirectUri: string; codeChallenge?: string }>()
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const realFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.origin !== ISSUER) return realFetch(input, init)
  if (url.pathname === '/.well-known/openid-configuration') {
    return json({
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/authorize`,
      token_endpoint: `${ISSUER}/token`,
      userinfo_endpoint: `${ISSUER}/userinfo`,
      jwks_uri: `${ISSUER}/jwks`,
      response_types_supported: ['code'],
      id_token_signing_alg_values_supported: ['RS256'],
    })
  }
  if (url.pathname === '/token') {
    const body = new URLSearchParams(String(init?.body))
    const grant = issued.get(body.get('code') ?? '')
    if (!grant || grant.redirectUri !== body.get('redirect_uri') || body.get('client_secret') !== 'test-secret') {
      return json({ error: 'invalid_grant' }, 400)
    }
    if (grant.codeChallenge) {
      const verifier = body.get('code_verifier') ?? ''
      if (createHash('sha256').update(verifier).digest('base64url') !== grant.codeChallenge) return json({ error: 'invalid_grant' }, 400)
    }
    const idToken = jwt.sign(grant.nonce ? { nonce: grant.nonce } : {}, privateKey, {
      algorithm: 'RS256', issuer: ISSUER, audience: 'roomer', subject, expiresIn: 60,
    })
    return json({ access_token: 'token', token_type: 'Bearer', id_token: idToken })
  }
  if (url.pathname === '/userinfo') return json({ sub: subject, email, email_verified: true, name: 'OIDC User' })
  return json({}, 404)
}

const app = await buildApp()

test.before(async () => {
  await upsertAuthConfig('OIDC', {
    enabled: true,
    config: { issuerUrl: ISSUER, clientId: 'roomer', clientSecret: encrypt('test-secret'), redirectUri: REDIRECT_URI },
  })
})

test.after(async () => {
  globalThis.fetch = realFetch
  await prisma.authConfig.deleteMany({ where: { provider: 'OIDC' } })
  await prisma.user.deleteMany({ where: { email } })
  await app.close()
  await prisma.$disconnect()
})

// Like a browser: when a name is set twice in one response, the last one wins.
const cookieHeader = (res: { cookies: Array<{ name: string; value: string }> }) =>
  [...new Map(res.cookies.map((c) => [c.name, c.value]))]
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('; ')

async function startLogin() {
  const res = await app.inject({ method: 'GET', url: '/api/v1/auth/oidc/authorize' })
  assert.equal(res.statusCode, 302, res.body)
  const target = new URL(res.headers.location as string)
  const params = target.searchParams
  const code = randomUUID()
  issued.set(code, { nonce: params.get('nonce')!, redirectUri: params.get('redirect_uri')!, codeChallenge: params.get('code_challenge')! })
  return { target, code, state: params.get('state')!, cookie: cookieHeader(res) }
}

test('OIDC sign-in completes using the saved redirect URI', async () => {
  const { target, code, state, cookie } = await startLogin()
  assert.equal(target.origin + target.pathname, `${ISSUER}/authorize`)
  assert.equal(target.searchParams.get('redirect_uri'), REDIRECT_URI)
  assert.equal(target.searchParams.get('code_challenge_method'), 'S256')

  const callback = `/api/v1/auth/oidc/callback?${new URLSearchParams({ code, state })}`
  const res = await app.inject({ method: 'GET', url: callback, headers: { cookie } })
  assert.equal(res.statusCode, 302, res.body)
  assert.equal(res.headers.location, 'https://roomer.example.test:8443/bookings')
  assert.ok(res.cookies.some((c) => c.name === 'access_token' && c.value))
  assert.equal((await prisma.user.findUnique({ where: { email } }))?.externalId, subject)

  // The stored state is single-use.
  const replay = await app.inject({ method: 'GET', url: callback, headers: { cookie } })
  assert.match(replay.headers.location as string, /error=oidc_callback_failed/)
})

test('OIDC sign-in works again from a browser that still has an earlier session', async () => {
  const first = await startLogin()
  const res = await app.inject({ method: 'GET', url: '/api/v1/auth/oidc/authorize', headers: { cookie: first.cookie } })
  assert.equal(res.statusCode, 302, res.body)
  const params = new URL(res.headers.location as string).searchParams
  const code = randomUUID()
  issued.set(code, { nonce: params.get('nonce')!, redirectUri: params.get('redirect_uri')!, codeChallenge: params.get('code_challenge')! })
  const done = await app.inject({
    method: 'GET',
    url: `/api/v1/auth/oidc/callback?${new URLSearchParams({ code, state: params.get('state')! })}`,
    headers: { cookie: cookieHeader(res) },
  })
  assert.equal(done.headers.location, 'https://roomer.example.test:8443/bookings')
})

test('a callback this browser did not start is refused', async () => {
  // A code from someone else's login, made without a state or nonce.
  const code = randomUUID()
  issued.set(code, { redirectUri: REDIRECT_URI })
  const refused = (res: { headers: Record<string, unknown>; cookies: Array<{ name: string }> }) => {
    assert.match(res.headers.location as string, /error=oidc_callback_failed/)
    assert.ok(!res.cookies.some((c) => c.name === 'access_token'))
  }
  refused(await app.inject({ method: 'GET', url: `/api/v1/auth/oidc/callback?code=${code}` }))

  // The same, sent to a browser that has its own login in progress.
  const own = await startLogin()
  refused(await app.inject({ method: 'GET', url: `/api/v1/auth/oidc/callback?code=${code}`, headers: { cookie: own.cookie } }))
})
