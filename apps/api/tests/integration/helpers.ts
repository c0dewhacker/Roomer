import { randomUUID } from 'node:crypto'

// Must be set before the app's modules load their validated environment.
process.env.ROOMER_SESSION_SECRET ??= 'b2f9a4c18d7e3f506a1b92c8d4e7f305'
process.env.ROOMER_ENCRYPTION_KEY ??= 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'

const { buildApp } = await import('../../src/app.js')
const { prisma } = await import('../../src/lib/prisma.js')
const { signAccessToken, TOKEN_COOKIE } = await import('../../src/lib/jwt.js')

export { prisma }
export const app = await buildApp()

/** One building with a floor, a zone and a desk, plus named users. */
export async function createOffice<Name extends string>(
  names: readonly Name[],
  settings: { zone?: { requiresApproval?: boolean }; building?: { workingHoursStart?: string; workingHoursEnd?: string; noShowReleaseEnabled?: boolean } } = {},
) {
  const suffix = randomUUID()
  const org = await prisma.organisation.create({ data: { name: `Test ${suffix}`, slug: `test-${suffix}` } })
  const building = await prisma.building.create({ data: { organisationId: org.id, name: 'Test building', timezone: 'UTC', ...settings.building } })
  const floor = await prisma.floor.create({ data: { buildingId: building.id, name: 'Test floor' } })
  const zone = await prisma.zone.create({ data: { floorId: floor.id, name: 'Test zone', colour: '#000000', ...settings.zone } })
  const category = await prisma.assetCategory.create({ data: { name: `Test ${suffix}` } })
  const desk = await prisma.asset.create({
    data: { categoryId: category.id, floorId: floor.id, primaryZoneId: zone.id, name: 'Desk', amenities: [], isBookable: true, bookingStatus: 'OPEN' },
  })
  const users = {} as Record<Name, { id: string }>
  for (const name of names) {
    users[name] = await prisma.user.create({
      data: { email: `${name}-${suffix}@example.test`, displayName: name, globalRole: name === 'admin' ? 'SUPER_ADMIN' : 'USER' },
    })
  }

  return {
    org, building, floor, zone, desk, users,
    async as(name: Name, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) {
      const user = await prisma.user.findUniqueOrThrow({ where: { id: users[name].id } })
      const token = signAccessToken({
        sub: user.id, role: user.globalRole, email: user.email, displayName: user.displayName, sessionStart: Math.floor(Date.now() / 1000),
      })
      const res = await app.inject({
        method, url: `/api/v1${url}`, payload,
        headers: { cookie: `${TOKEN_COOKIE}=${token}`, origin: process.env.ROOMER_CORS_ORIGIN ?? 'http://localhost:5173' },
      })
      return { status: res.statusCode, body: res.json() }
    },
    async cleanUp() {
      await prisma.asset.deleteMany({ where: { id: desk.id } })
      await prisma.user.deleteMany({ where: { id: { in: Object.values<{ id: string }>(users).map((u) => u.id) } } })
      await prisma.organisation.delete({ where: { id: org.id } })
      await prisma.assetCategory.delete({ where: { id: category.id } })
    },
  }
}

/** A time on a weekday-agnostic day next week, in UTC. */
export function nextWeek(time: string): Date {
  const day = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  return new Date(`${day}T${time}:00.000Z`)
}
