import assert from 'node:assert/strict'
import test from 'node:test'
import type net from 'node:net'
import { randomUUID } from 'node:crypto'
import ldap from 'ldapjs'

process.env.ROOMER_ENCRYPTION_KEY ??= 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'
process.env.ROOMER_SESSION_SECRET ??= 'b2f9a4c18d7e3f506a1b92c8d4e7f305'

const { prisma } = await import('../../src/lib/prisma.js')
const { syncLdapUsers } = await import('../../src/lib/ldap.js')

const SIZE_LIMIT = 100
const suffix = randomUUID().slice(0, 8)
const people = Array.from({ length: 120 }, (_, i) => `person${i}-${suffix}`)
let paging: 'supported' | 'unsupported' | 'lost' = 'supported'

// Behaves like Active Directory: never more than SIZE_LIMIT entries at once.
const directory = ldap.createServer()
directory.bind('', (_req: any, res: any, next: any) => { res.end(); return next() })
directory.search('', (req: any, res: any, next: any) => {
  const send = (names: string[]) => names.forEach((name) => res.send({
    dn: `cn=${name},dc=example,dc=test`, attributes: { mail: `${name}@example.test`, displayName: name },
  }))
  const control = req.controls.find((c: any) => c.type === ldap.PagedResultsControl.OID)
  const offset = control?.value.cookie?.length ? Number(control.value.cookie.toString()) : 0
  if (paging === 'unsupported' || (paging === 'lost' && offset > 0)) {
    send(people.slice(0, 10))
  } else if (control) {
    const end = offset + Math.min(control.value.size, SIZE_LIMIT)
    send(people.slice(offset, end))
    res.addControl(new ldap.PagedResultsControl({ value: { size: 0, cookie: Buffer.from(end < people.length ? String(end) : '') } }))
  } else {
    send(people.slice(0, SIZE_LIMIT))
    return next(new ldap.SizeLimitExceededError())
  }
  res.end()
  return next()
})

test.before(() => new Promise<void>((resolve) => { directory.listen(0, '127.0.0.1', () => resolve()) }))
test.after(async () => {
  directory.close()
  await prisma.user.deleteMany({ where: { email: { endsWith: `-${suffix}@example.test` } } })
  await prisma.$disconnect()
})

const config = () => ({
  url: `ldap://127.0.0.1:${(directory.address() as net.AddressInfo).port}`,
  bindDN: 'cn=service', bindCredentials: 'secret', searchBase: 'dc=example,dc=test', searchFilter: '(mail={{username}})',
}) as Parameters<typeof syncLdapUsers>[0]

test('the directory sync reads past the server\'s size limit', async () => {
  paging = 'supported'
  const result = await syncLdapUsers(config())
  assert.deepEqual(result.errors, [])
  assert.equal(result.created, people.length)
})

test('a server without paging is still read, but losing it part-way fails the sync', async () => {
  paging = 'unsupported'
  assert.equal((await syncLdapUsers(config())).updated, 10)
  paging = 'lost'
  await assert.rejects(syncLdapUsers(config()))
})
