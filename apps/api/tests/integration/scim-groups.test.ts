import assert from 'node:assert/strict'
import test from 'node:test'
import { app, createOffice, prisma } from './helpers.js'

const { hashScimToken } = await import('../../src/lib/scim-helpers.js')
const TOKEN = 'scim-groups-test-token'

test.before(async () => { await prisma.scimConfig.create({ data: { enabled: true, tokenHash: hashScimToken(TOKEN) } }) })
test.after(async () => {
  await prisma.scimConfig.deleteMany({ where: { tokenHash: hashScimToken(TOKEN) } })
  await app.close()
  await prisma.$disconnect()
})

async function scim(method: 'PUT' | 'PATCH', url: string, payload: object) {
  const res = await app.inject({ method, url: `/scim/v2${url}`, payload, headers: { authorization: `Bearer ${TOKEN}` } })
  return { status: res.statusCode, body: res.body ? res.json() : null }
}

test('a group can be renamed the way Okta does it, with an attribute object and no path', async () => {
  const office = await createOffice([])
  try {
    const group = await prisma.userGroup.create({ data: { organisationId: office.org.id, name: 'Sales' } })
    const res = await scim('PATCH', `/Groups/${group.id}`, {
      Operations: [{ op: 'replace', value: { id: group.id, displayName: 'Field Sales' } }],
    })
    assert.equal(res.status, 204, JSON.stringify(res.body))
    assert.equal((await prisma.userGroup.findUniqueOrThrow({ where: { id: group.id } })).name, 'Field Sales')
  } finally { await office.cleanUp() }
})

test('PUT replaces a group\'s name and members', async () => {
  const office = await createOffice(['stays', 'leaves', 'joins'])
  try {
    const { stays, leaves, joins } = office.users
    const group = await prisma.userGroup.create({ data: {
      organisationId: office.org.id, name: 'Sales', members: { create: [{ userId: stays.id }, { userId: leaves.id }] },
    } })
    const members = async () => new Set((await prisma.userGroupMember.findMany({ where: { groupId: group.id } })).map((m) => m.userId))

    const res = await scim('PUT', `/Groups/${group.id}`, { displayName: 'Field Sales', members: [{ value: stays.id }, { value: joins.id }] })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.equal(res.body.displayName, 'Field Sales')
    assert.equal(res.body.members.length, 2)
    assert.deepEqual(await members(), new Set([stays.id, joins.id]))

    // Leaving members out keeps them, an empty list removes them.
    assert.equal((await scim('PUT', `/Groups/${group.id}`, { displayName: 'Sales' })).status, 200)
    assert.equal((await members()).size, 2)
    assert.equal((await scim('PUT', `/Groups/${group.id}`, { displayName: 'Sales', members: [] })).status, 200)
    assert.equal((await members()).size, 0)
  } finally { await office.cleanUp() }
})

test('PUT refuses a missing group, a missing name, a taken name and a privileged group', async () => {
  const office = await createOffice(['member'])
  try {
    const group = await prisma.userGroup.create({ data: { organisationId: office.org.id, name: 'Sales' } })
    await prisma.userGroup.create({ data: { organisationId: office.org.id, name: 'Support' } })
    const admins = await prisma.userGroup.create({ data: { organisationId: office.org.id, name: 'Admins', globalRole: 'SUPER_ADMIN' } })

    assert.equal((await scim('PUT', '/Groups/missing', { displayName: 'X' })).status, 404)
    assert.equal((await scim('PUT', `/Groups/${group.id}`, { members: [] })).status, 400)
    assert.equal((await scim('PUT', `/Groups/${group.id}`, { displayName: 'Support' })).status, 409)
    const refused = await scim('PUT', `/Groups/${admins.id}`, { displayName: 'Admins', members: [{ value: office.users.member.id }] })
    assert.equal(refused.status, 403)
    assert.equal(await prisma.userGroupMember.count({ where: { groupId: admins.id } }), 0)
  } finally { await office.cleanUp() }
})
