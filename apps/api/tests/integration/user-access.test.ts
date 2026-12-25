import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { app, createOffice, nextWeek, prisma } from './helpers.js'

const { hashScimToken } = await import('../../src/lib/scim-helpers.js')
const { getBoss } = await import('../../src/lib/queue.js')

const SCIM_TOKEN = 'scim-test-token'

test.before(async () => { await getBoss().start(); await getBoss().createQueue('send-notification') })
test.after(async () => { await app.close(); await prisma.$disconnect() })

const scim = (method: 'PUT' | 'PATCH' | 'DELETE', id: string, payload?: object) => app.inject({
  method, url: `/scim/v2/Users/${id}`, payload, headers: { authorization: `Bearer ${SCIM_TOKEN}` },
})

test('SCIM cannot change people whose manager or admin role comes from a group', async () => {
  const office = await createOffice(['manager', 'admingroup', 'member'])
  const config = await prisma.scimConfig.create({ data: { enabled: true, tokenHash: hashScimToken(SCIM_TOKEN) } })
  const group = (name: string, userId: string, data = {}) => prisma.userGroup.create({
    data: { organisationId: office.org.id, name, members: { create: { userId } }, ...data },
  })
  try {
    await group('Managers', office.users.manager.id, {
      groupResourceRoles: { create: { role: 'BUILDING_ADMIN', scopeType: 'BUILDING', buildingId: office.building.id } },
    })
    await group('Admins', office.users.admingroup.id, { globalRole: 'SUPER_ADMIN' })
    await group('Staff', office.users.member.id)

    const email = `taken-over-${randomUUID()}@example.test`
    for (const { id } of [office.users.manager, office.users.admingroup]) {
      const before = await prisma.user.findUniqueOrThrow({ where: { id } })
      const attempts = [
        await scim('PUT', id, { userName: email }),
        await scim('PATCH', id, { Operations: [{ op: 'replace', path: 'userName', value: email }] }),
        await scim('DELETE', id),
      ]
      assert.deepEqual(attempts.map((r) => r.statusCode), [403, 403, 403])
      assert.deepEqual(await prisma.user.findUniqueOrThrow({ where: { id } }), before)
    }

    const ordinary = await scim('PUT', office.users.member.id, { userName: email })
    assert.equal(ordinary.statusCode, 200, ordinary.body)
  } finally {
    await prisma.scimConfig.delete({ where: { id: config.id } })
    await office.cleanUp()
  }
})

test('a user import changes a role only when the file gives one', async () => {
  const office = await createOffice(['admin'])
  const suffix = randomUUID()
  const other = await prisma.user.create({ data: { email: `other-${suffix}@example.test`, displayName: 'Other', globalRole: 'SUPER_ADMIN' } })
  const newcomer = `new-${suffix}@example.test`
  const importRow = async (row: Record<string, string>) => {
    const res = await office.as('admin', 'POST', '/users/bulk-import', { rows: [{ send_welcome_email: 'false', ...row }] })
    assert.deepEqual(res.body.data?.errors, [], JSON.stringify(res.body))
    return (await prisma.user.findUniqueOrThrow({ where: { email: row.email } })).globalRole
  }
  try {
    assert.equal(await importRow({ email: other.email, display_name: 'No column' }), 'SUPER_ADMIN')
    assert.equal(await importRow({ email: other.email, display_name: 'Blank cell', global_role: '' }), 'SUPER_ADMIN')
    assert.equal(await importRow({ email: other.email, display_name: 'Demoted', global_role: 'USER' }), 'USER')
    assert.equal(await importRow({ email: newcomer, display_name: 'New' }), 'USER')
  } finally {
    await prisma.user.deleteMany({ where: { email: { in: [other.email, newcomer] } } })
    await office.cleanUp()
  }
})

test("a desk's bookings show other people's details only to its managers", async () => {
  const office = await createOffice(['admin', 'manager', 'colleague', 'owner'])
  try {
    await prisma.userResourceRole.create({
      data: { userId: office.users.manager.id, role: 'FLOOR_MANAGER', scopeType: 'FLOOR', floorId: office.floor.id },
    })
    const book = (from: string, to: string, data: { userId: string; status?: 'CANCELLED' }) => prisma.booking.create({
      data: { assetId: office.desk.id, startsAt: nextWeek(from), endsAt: nextWeek(to), notes: 'Private note', guestName: 'Guest', guestEmail: 'guest@example.test', ...data },
    })
    await book('09:00', '10:00', { userId: office.users.owner.id })
    await book('11:00', '12:00', { userId: office.users.owner.id, status: 'CANCELLED' })
    const mine = await book('13:00', '14:00', { userId: office.users.colleague.id })

    const url = `/assets/${office.desk.id}/bookings`
    const seen = (await office.as('colleague', 'GET', url)).body.data
    assert.equal(seen.length, 2)
    assert.deepEqual(seen[0], { startsAt: nextWeek('09:00').toISOString(), endsAt: nextWeek('10:00').toISOString() })
    assert.equal(seen[1].id, mine.id)
    assert.equal(seen[1].notes, 'Private note')

    for (const name of ['admin', 'manager'] as const) {
      const full = (await office.as(name, 'GET', url)).body.data
      assert.equal(full.length, 3)
      assert.equal(full[0].user.id, office.users.owner.id)
      assert.ok(!('guestCheckInToken' in full[0]))
    }
  } finally { await office.cleanUp() }
})
