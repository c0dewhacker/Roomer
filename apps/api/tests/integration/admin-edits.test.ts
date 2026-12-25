import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import bcryptjs from 'bcryptjs'
import { app, createOffice, prisma } from './helpers.js'

const { signAccessToken, TOKEN_COOKIE } = await import('../../src/lib/jwt.js')

test.after(async () => { await app.close(); await prisma.$disconnect() })

test('asset tags can be cleared, and a tag already in use is reported as such', async () => {
  const office = await createOffice(['admin'])
  const tag = randomUUID()
  const other = await prisma.asset.create({ data: { categoryId: office.desk.categoryId, name: 'Other', amenities: [], assetTag: tag } })
  try {
    const taken = await office.as('admin', 'PATCH', `/assets/${office.desk.id}`, { assetTag: tag })
    assert.equal(taken.status, 409, JSON.stringify(taken.body))
    assert.equal(taken.body.error.message, 'Asset tag already in use')

    const cleared = await office.as('admin', 'PATCH', `/assets/${other.id}`, { assetTag: '', serialNumber: '' })
    assert.equal(cleared.status, 200, JSON.stringify(cleared.body))
    assert.equal((await prisma.asset.findUniqueOrThrow({ where: { id: other.id } })).assetTag, null)
    assert.equal((await office.as('admin', 'PATCH', `/assets/${office.desk.id}`, { assetTag: tag })).status, 200)
  } finally {
    await prisma.asset.delete({ where: { id: other.id } })
    await office.cleanUp()
  }
})

test('renaming a category to a name in use is reported as such', async () => {
  const office = await createOffice(['admin'])
  const other = await prisma.assetCategory.create({ data: { name: `Other ${randomUUID()}` } })
  try {
    const taken = await office.as('admin', 'PATCH', `/assets/categories/${office.desk.categoryId}`, { name: other.name })
    assert.equal(taken.status, 409, JSON.stringify(taken.body))
    assert.equal(taken.body.error.message, 'Category name already exists')
  } finally {
    await prisma.assetCategory.delete({ where: { id: other.id } })
    await office.cleanUp()
  }
})

test('an unusable logo, favicon or category icon is a bad request, not a server error', async () => {
  const office = await createOffice(['admin'])
  try {
    const admin = await prisma.user.findUniqueOrThrow({ where: { id: office.users.admin.id } })
    const token = signAccessToken({
      sub: admin.id, role: admin.globalRole, email: admin.email, displayName: admin.displayName, sessionStart: Math.floor(Date.now() / 1000),
    })
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const uploads = { 'not an image': Buffer.from('hello'), 'broken image': Buffer.concat([pngSignature, Buffer.from('garbage')]) }
    for (const url of ['/settings/branding/logo', '/settings/branding/favicon', `/assets/categories/${office.desk.categoryId}/icon`]) {
      for (const [name, content] of Object.entries(uploads)) {
        const boundary = 'test-boundary'
        const res = await app.inject({
          method: 'POST', url: `/api/v1${url}`,
          headers: {
            cookie: `${TOKEN_COOKIE}=${token}`, origin: process.env.ROOMER_CORS_ORIGIN ?? 'http://localhost:5173',
            'content-type': `multipart/form-data; boundary=${boundary}`,
          },
          payload: Buffer.concat([
            Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="logo.png"\r\nContent-Type: image/png\r\n\r\n`),
            content, Buffer.from(`\r\n--${boundary}--\r\n`),
          ]),
        })
        assert.equal(res.statusCode, 400, `${url} with ${name}: ${res.body}`)
        assert.equal(res.json().error.code, 'INVALID_FILE')
      }
    }
  } finally { await office.cleanUp() }
})

test('the user import returns the passwords it generated, and only those', async () => {
  const office = await createOffice(['admin'])
  const suffix = randomUUID()
  const emails = { generated: `generated-${suffix}@example.test`, given: `given-${suffix}@example.test` }
  try {
    const res = await office.as('admin', 'POST', '/users/bulk-import', { rows: [
      { email: emails.generated, display_name: 'Generated', password: '', send_welcome_email: 'false' },
      { email: emails.given, display_name: 'Given', password: 'chosen-password-1', send_welcome_email: 'false' },
    ] })
    assert.equal(res.status, 200, JSON.stringify(res.body))
    assert.equal(res.body.data.created, 2)
    const [entry, ...rest] = res.body.data.generatedPasswords
    assert.equal(rest.length, 0)
    assert.equal(entry.email, emails.generated)
    const user = await prisma.user.findUniqueOrThrow({ where: { email: emails.generated } })
    assert.ok(await bcryptjs.compare(entry.password, user.passwordHash!))
    const audit = await prisma.auditLog.findMany({ where: { actorId: office.users.admin.id } })
    assert.ok(!JSON.stringify(audit).includes(entry.password))
  } finally {
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } })
    await office.cleanUp()
  }
})

test('building admins get the building of each asset, so the web app can tell what they manage', async () => {
  const office = await createOffice(['manager'])
  try {
    await prisma.userResourceRole.create({ data: {
      userId: office.users.manager.id, role: 'BUILDING_ADMIN', scopeType: 'BUILDING', buildingId: office.building.id,
    } })
    const res = await office.as('manager', 'GET', '/assets')
    assert.deepEqual(res.body.data.map((a: { floor: unknown }) => a.floor), [{ buildingId: office.building.id }])
  } finally { await office.cleanUp() }
})
