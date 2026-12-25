import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import ldap from 'ldapjs'
import { app, createOffice, prisma } from './helpers.js'

const { syncLdapUsers } = await import('../../src/lib/ldap.js')
const { getBoss } = await import('../../src/lib/queue.js')

// A small directory whose entries each test sets.
let people: string[] = []
const directory = ldap.createServer()
directory.bind('', (_req: any, res: any, next: any) => { res.end(); return next() })
directory.search('', (_req: any, res: any, next: any) => {
  for (const name of people) {
    res.send({ dn: `cn=${name},dc=example,dc=test`, attributes: { mail: `${name}@example.test`, displayName: name } })
  }
  res.end()
  return next()
})

const sync = () => syncLdapUsers({
  url: `ldap://127.0.0.1:${(directory.address() as AddressInfo).port}`,
  bindDN: 'cn=service', bindCredentials: 'secret', searchBase: 'dc=example,dc=test', searchFilter: '(mail={{email}})',
  deactivateMissing: true,
})
const statusOf = async (name: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { email: `${name}@example.test` } })).accountStatus

test.before(async () => {
  await getBoss().start()
  await new Promise<void>((resolve) => directory.listen(0, '127.0.0.1', resolve))
})
test.after(async () => {
  directory.close()
  await app.close()
  await prisma.$disconnect()
})

test('sync lifts only the blocks it applied itself', async () => {
  const office = await createOffice(['admin'])
  const [suspended, returning, both] = ['suspended', 'returning', 'both'].map((n) => `${n}-${randomUUID()}`) as [string, string, string]
  // Someone always present, because an empty result never deactivates anyone.
  const present = `present-${randomUUID()}`
  const all = [suspended, returning, both, present]
  const suspend = async (name: string) => {
    const { id } = await prisma.user.findUniqueOrThrow({ where: { email: `${name}@example.test` } })
    const res = await office.as('admin', 'PATCH', `/users/${id}`, { accountStatus: 'BLOCKED' })
    assert.equal(res.status, 200, JSON.stringify(res.body))
  }
  try {
    people = all
    assert.equal((await sync()).created, 4)

    await suspend(suspended)
    await sync()
    assert.equal(await statusOf(suspended), 'BLOCKED', 'an admin suspension survives a sync')

    people = [suspended, present]
    await sync()
    assert.equal(await statusOf(returning), 'BLOCKED')
    assert.equal(await statusOf(both), 'BLOCKED')
    // An admin suspends someone the sync had already blocked.
    await suspend(both)

    people = all
    await sync()
    assert.equal(await statusOf(returning), 'ACTIVE', 'back in the directory, so active again')
    assert.equal(await statusOf(both), 'BLOCKED', "the admin's suspension replaces the sync's block")
    assert.equal(await statusOf(suspended), 'BLOCKED')
    assert.equal(await statusOf(present), 'ACTIVE')
  } finally {
    await prisma.user.deleteMany({ where: { email: { in: all.map((n) => `${n}@example.test`) } } })
    await office.cleanUp()
  }
})
