import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import tls from 'node:tls'
import ldap from 'ldapjs'

process.env.ROOMER_ENCRYPTION_KEY ??= 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'
process.env.ROOMER_SESSION_SECRET ??= 'b2f9a4c18d7e3f506a1b92c8d4e7f305'

const { prisma, upsertAuthConfig } = await import('../../src/lib/prisma.js')
const { authenticateWithLdap } = await import('../../src/lib/ldap.js')

const SERVICE_PASSWORD = 'service-account-password'
const USER_PASSWORD = 'jane-password'
const STARTTLS_OID = '1.3.6.1.4.1.1466.20037'

const dir = mkdtempSync(path.join(tmpdir(), 'roomer-ldap-'))
execFileSync('openssl', [
  'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost',
  '-addext', 'subjectAltName=DNS:localhost',
  '-keyout', path.join(dir, 'key.pem'), '-out', path.join(dir, 'cert.pem'),
], { stdio: 'ignore' })
const key = readFileSync(path.join(dir, 'key.pem'))
const cert = readFileSync(path.join(dir, 'cert.pem'))

// A small directory holding one user.
const directory = ldap.createServer()
directory.bind('', (req: any, res: any, next: any) => {
  const passwords: Record<string, string> = {
    'cn=service,dc=example,dc=test': SERVICE_PASSWORD,
    'cn=jane,dc=example,dc=test': USER_PASSWORD,
  }
  if (passwords[req.dn.toString().replace(/\s/g, '')] !== req.credentials) return next(new ldap.InvalidCredentialsError())
  res.end()
  return next()
})
directory.search('', (_req: any, res: any, next: any) => {
  res.send({ dn: 'cn=jane,dc=example,dc=test', attributes: { mail: 'jane@example.test', displayName: 'Jane', memberOf: 'staff' } })
  res.end()
  return next()
})

// ldapjs servers can't do STARTTLS, so this sits in front of the directory,
// answers the STARTTLS request, and records every byte that arrives unencrypted.
let mode: 'accept' | 'refuse' | 'stall' = 'accept'
let plaintext = Buffer.alloc(0)
let upgrades = 0
const sockets = new Set<net.Socket>()

const front = net.createServer((socket) => {
  sockets.add(socket)
  socket.on('error', () => {})
  socket.on('close', () => sockets.delete(socket))
  const upstream = net.connect((directory.address() as net.AddressInfo).port, '127.0.0.1')
  upstream.on('error', () => {})
  socket.on('close', () => upstream.destroy())
  upstream.on('close', () => socket.destroy())

  socket.once('data', (first) => {
    plaintext = Buffer.concat([plaintext, first])
    if (!first.includes(STARTTLS_OID)) {
      socket.on('data', (chunk) => { plaintext = Buffer.concat([plaintext, chunk]) })
      upstream.write(first)
      socket.pipe(upstream)
      upstream.pipe(socket)
      return
    }
    // ExtendedResponse for the same message ID: success (0) or protocolError (2).
    const reply = Buffer.from([0x30, 12, 2, 1, first[4]!, 0x78, 7, 10, 1, mode === 'refuse' ? 2 : 0, 4, 0, 4, 0])
    if (mode !== 'accept') {
      socket.on('data', (chunk) => { if (mode === 'refuse') plaintext = Buffer.concat([plaintext, chunk]) })
      socket.write(reply)
      return
    }
    socket.write(reply)
    const secure = new tls.TLSSocket(socket, { isServer: true, key, cert })
    secure.on('error', () => {})
    secure.once('secure', () => { upgrades++ })
    secure.pipe(upstream)
    upstream.pipe(secure)
  })
})

async function configure(overrides: Record<string, unknown>) {
  plaintext = Buffer.alloc(0)
  upgrades = 0
  await upsertAuthConfig('LDAP', {
    enabled: true,
    config: {
      url: `ldap://localhost:${(front.address() as net.AddressInfo).port}`,
      bindDN: 'cn=service,dc=example,dc=test',
      bindCredentials: SERVICE_PASSWORD,
      searchBase: 'dc=example,dc=test',
      searchFilter: '(mail={{email}})',
      ...overrides,
    },
  })
}

const login = (password = USER_PASSWORD) => authenticateWithLdap('jane@example.test', password)
const assertNoPasswordSeen = () => {
  assert.ok(!plaintext.includes(SERVICE_PASSWORD), 'service password sent unencrypted')
  assert.ok(!plaintext.includes(USER_PASSWORD), 'user password sent unencrypted')
}

test.before(async () => {
  await new Promise<void>((resolve) => directory.listen(0, '127.0.0.1', resolve))
  await new Promise<void>((resolve) => front.listen(0, 'localhost', resolve))
})

test.after(async () => {
  for (const socket of sockets) socket.destroy()
  front.close()
  directory.close()
  rmSync(dir, { recursive: true })
  await prisma.authConfig.deleteMany({ where: { provider: 'LDAP' } })
  await prisma.$disconnect()
})

test('Use TLS encrypts an ldap:// connection before any password is sent', async () => {
  mode = 'accept'
  await configure({ tlsEnabled: true, tlsRejectUnauthorized: false })
  assert.equal((await login())?.email, 'jane@example.test')
  assert.equal(upgrades, 2, 'both the service and the user connection are encrypted')
  assertNoPasswordSeen()
  assert.equal(await login('wrong'), null)
})

test('a certificate that does not verify is refused by default', async () => {
  mode = 'accept'
  await configure({ tlsEnabled: true })
  assert.equal(await login(), null)
  assertNoPasswordSeen()
})

test('a trusted certificate is accepted only for its own host name', async (t) => {
  if (!('setDefaultCACertificates' in tls)) return t.skip('needs Node 24.5+')
  mode = 'accept'
  const original = tls.getCACertificates('default')
  tls.setDefaultCACertificates([...original, cert.toString()])
  try {
    await configure({ tlsEnabled: true })
    assert.equal((await login())?.email, 'jane@example.test')

    const { port, address } = front.address() as net.AddressInfo
    const literal = address.includes(':') ? `[${address}]` : address
    await configure({ tlsEnabled: true, url: `ldap://${literal}:${port}` })
    assert.equal(await login(), null)
    assertNoPasswordSeen()
  } finally {
    tls.setDefaultCACertificates(original)
  }
})

test('sign-in fails without sending a password when the server refuses STARTTLS', async () => {
  mode = 'refuse'
  await configure({ tlsEnabled: true, tlsRejectUnauthorized: false })
  assert.equal(await login(), null)
  assertNoPasswordSeen()
})

test('sign-in fails instead of hanging when the TLS handshake stalls', { timeout: 15_000 }, async () => {
  mode = 'stall'
  await configure({ tlsEnabled: true, tlsRejectUnauthorized: false })
  assert.equal(await login(), null)
})

test('ldap:// without Use TLS still works as before', async () => {
  mode = 'accept'
  await configure({ tlsEnabled: false })
  assert.equal((await login())?.email, 'jane@example.test')
  assert.equal(upgrades, 0)
})
