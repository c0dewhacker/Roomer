import { PrismaClient, BookableStatus, AssetStatus } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'
import bcryptjs from 'bcryptjs'
import { randomBytes } from 'crypto'

const r = (name: string): string | undefined => process.env[`ROOMER_${name}`] ?? process.env[name]

// Docker Compose passes unset optional variables through as "", which must
// count as unset or the account gets a blank password nobody can sign in with.
const seedPassword = (name: string): string | undefined => r(name)?.trim() ? r(name) : undefined

const pool = new Pool({ connectionString: r('DATABASE_URL') })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

// Earlier versions stored a blank password when the variable was empty. The
// login form rejects blank passwords, so such an account is locked out.
const hasBlankPassword = (user: { passwordHash: string | null } | null): boolean =>
  !!user?.passwordHash && bcryptjs.compareSync('', user.passwordHash)

// ─── Core seed (always runs) ──────────────────────────────────────────────────
// Creates the organisation and super-admin account. Both are idempotent, so
// re-running on an existing database is safe.

async function seedCore() {
  // Roomer is single-tenant: the API reads the organisation with findFirst(),
  // so there must only ever be one. Reuse whichever exists — matching by slug
  // isn't safe, as the slug can change after first start — and create the
  // default only on an empty database.
  const org =
    (await prisma.organisation.findFirst({ orderBy: { createdAt: 'asc' } })) ??
    (await prisma.organisation.create({
      data: {
        name: 'My Organisation',
        slug: 'default',
      },
    }))
  await removeStrayDefaultOrganisations(org.id)
  console.log(`[seed] Organisation: ${org.name} (${org.id})`)

  // Super-admin — created once only. Password is never overwritten on re-runs
  // so the log line only ever appears on first startup, not on every restart.
  const adminEmail = r('SEED_ADMIN_EMAIL') ?? 'admin@roomer.local'
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail }, select: { id: true, passwordHash: true } })
  const repairAdmin = hasBlankPassword(existingAdmin)
  if (!existingAdmin || repairAdmin) {
    const rawAdminPassword = seedPassword('SEED_ADMIN_PASSWORD') ?? (() => {
      const generated = randomBytes(16).toString('hex')
      console.log('[seed] ══════════════════════════════════════════════════')
      console.log(`[seed] Admin password (shown once): ${generated}`)
      console.log('[seed] ══════════════════════════════════════════════════')
      return generated
    })()
    const adminHash = bcryptjs.hashSync(rawAdminPassword, 12)
    if (existingAdmin) {
      await prisma.user.update({ where: { id: existingAdmin.id }, data: { passwordHash: adminHash } })
      console.log(`[seed] Admin had a blank password, new one set: ${adminEmail}`)
    } else {
      await prisma.user.create({
        data: {
          email: adminEmail,
          displayName: 'Admin',
          passwordHash: adminHash,
          globalRole: 'SUPER_ADMIN',
          accountStatus: 'ACTIVE',
        },
      })
      console.log(`[seed] Admin created: ${adminEmail}`)
    }
  } else {
    console.log(`[seed] Admin already exists: ${adminEmail}`)
  }

  return { org }
}

// Older seeds renamed the organisation's slug to "acme" for demo data, then on
// the next start looked it up by slug "default", didn't find it, and created a
// second, empty organisation before crashing on the rename. Remove that
// leftover so findFirst() can't pick it — only if nothing hangs off it.
async function removeStrayDefaultOrganisations(keepId: string) {
  const strays = await prisma.organisation.findMany({
    where: { id: { not: keepId }, slug: 'default' },
    select: { id: true, _count: { select: { buildings: true, groups: true, departments: true } } },
  })
  for (const stray of strays) {
    const { buildings, groups, departments } = stray._count
    if (buildings + groups + departments > 0) {
      console.warn(`[seed] Extra organisation ${stray.id} has data — leaving it in place`)
      continue
    }
    await prisma.organisation.delete({ where: { id: stray.id } })
    console.log(`[seed] Removed empty duplicate organisation ${stray.id}`)
  }
}

// ─── Demo seed (runs when SEED_DEMO_DATA=true) ────────────────────────────────
// Populates a realistic-looking workspace with one building, one floor, two
// zones, six desks and a regular test user. Useful for demos and development.
// Only ever seeds a fresh workspace: if real buildings already exist the flag
// is ignored, so turning it on against a live database can't mix demo desks
// and a test login into it.

async function seedDemoData(orgId: string) {
  const otherBuildings = await prisma.building.count({ where: { id: { not: 'seed-building-001' } } })
  if (otherBuildings > 0) {
    console.log('[seed] Existing workspace found — skipping demo data')
    return
  }

  // Regular test user — created once only, same pattern as admin.
  const existingUser = await prisma.user.findUnique({ where: { email: 'user@roomer.local' }, select: { id: true, passwordHash: true } })
  if (!existingUser || hasBlankPassword(existingUser)) {
    const rawUserPassword = seedPassword('SEED_USER_PASSWORD') ?? (() => {
      const generated = randomBytes(16).toString('hex')
      console.log(`[seed] Test user password (shown once): ${generated}`)
      return generated
    })()
    const userHash = bcryptjs.hashSync(rawUserPassword, 12)
    if (existingUser) {
      await prisma.user.update({ where: { id: existingUser.id }, data: { passwordHash: userHash } })
      console.log('[seed] Test user had a blank password, new one set: user@roomer.local')
    } else {
      await prisma.user.create({
        data: {
          email: 'user@roomer.local',
          displayName: 'Test User',
          passwordHash: userHash,
          globalRole: 'USER',
          accountStatus: 'ACTIVE',
        },
      })
      console.log('[seed] Test user created: user@roomer.local')
    }
  } else {
    console.log('[seed] Test user already exists: user@roomer.local')
  }

  // Demo name, unless an admin has already renamed it. The slug is left alone.
  await prisma.organisation.updateMany({
    where: { id: orgId, name: 'My Organisation' },
    data: { name: 'Acme Corp' },
  })

  const building = await prisma.building.upsert({
    where: { id: 'seed-building-001' },
    update: {},
    create: {
      id: 'seed-building-001',
      organisationId: orgId,
      name: 'Acme HQ',
      address: '1 Acme Street, London, EC1A 1BB',
    },
  })
  console.log(`[seed] Building: ${building.name}`)

  const floor = await prisma.floor.upsert({
    where: { id: 'seed-floor-001' },
    update: {},
    create: {
      id: 'seed-floor-001',
      buildingId: building.id,
      name: 'Ground Floor',
      level: 0,
    },
  })

  const zoneGroup = await prisma.zoneGroup.upsert({
    where: { id: 'seed-zone-group-001' },
    update: {},
    create: { id: 'seed-zone-group-001', floorId: floor.id, name: 'Main Office' },
  })

  const zoneA = await prisma.zone.upsert({
    where: { id: 'seed-zone-001' },
    update: {},
    create: { id: 'seed-zone-001', floorId: floor.id, zoneGroupId: zoneGroup.id, name: 'Open Plan', colour: '#6366f1' },
  })

  const zoneB = await prisma.zone.upsert({
    where: { id: 'seed-zone-002' },
    update: {},
    create: { id: 'seed-zone-002', floorId: floor.id, name: 'Quiet Zone', colour: '#10b981' },
  })
  console.log(`[seed] Zones: ${zoneA.name}, ${zoneB.name}`)

  const deskCategory = await prisma.assetCategory.upsert({
    where: { name: 'Desk' },
    update: {},
    create: { name: 'Desk', description: 'Bookable desk space on the floor plan', defaultIsBookable: true, defaultIcon: 'monitor' },
  })

  await prisma.assetCategory.upsert({
    where: { name: 'IT Equipment' },
    update: {},
    create: { name: 'IT Equipment', description: 'Laptops, monitors, keyboards, mice, docking stations' },
  })

  await prisma.assetCategory.upsert({
    where: { name: 'Furniture' },
    update: {},
    create: { name: 'Furniture', description: 'Chairs, desks, standing desk converters' },
  })

  const desksData = [
    { id: 'seed-desk-001', primaryZoneId: zoneA.id, name: 'A1', x: 20, y: 30, bookingStatus: BookableStatus.OPEN,       status: AssetStatus.AVAILABLE, amenities: ['monitor', 'docking-station'] },
    { id: 'seed-desk-002', primaryZoneId: zoneA.id, name: 'A2', x: 30, y: 30, bookingStatus: BookableStatus.OPEN,       status: AssetStatus.AVAILABLE, amenities: ['monitor'] },
    { id: 'seed-desk-003', primaryZoneId: zoneA.id, name: 'A3', x: 40, y: 30, bookingStatus: BookableStatus.RESTRICTED, status: AssetStatus.AVAILABLE, amenities: ['monitor', 'standing-desk'] },
    { id: 'seed-desk-004', primaryZoneId: zoneB.id, name: 'B1', x: 60, y: 50, bookingStatus: BookableStatus.OPEN,       status: AssetStatus.AVAILABLE, amenities: ['monitor', 'keyboard', 'mouse'] },
    { id: 'seed-desk-005', primaryZoneId: zoneB.id, name: 'B2', x: 70, y: 50, bookingStatus: BookableStatus.OPEN,       status: AssetStatus.AVAILABLE, amenities: ['monitor'] },
    { id: 'seed-desk-006', primaryZoneId: zoneB.id, name: 'B3', x: 80, y: 50, bookingStatus: BookableStatus.DISABLED,   status: AssetStatus.DISABLED,  amenities: [] },
  ]

  for (const desk of desksData) {
    await prisma.asset.upsert({
      where: { id: desk.id },
      update: {},
      create: {
        ...desk,
        floorId: floor.id,
        categoryId: deskCategory.id,
        isBookable: true,
        bookingLabel: 'Desk',
        width: 3,
        height: 2,
        rotation: 0,
      },
    })
  }
  console.log(`[seed] Created ${desksData.length} desks`)
}

// ─── Entry point ──────────────────────────────────────────────────────────────

async function main() {
  // Each API replica starts this script. Hold a session-level database lock
  // across every seed write so concurrent pod rollouts cannot both create
  // the first organisation or admin account.
  const lockClient = await pool.connect()
  await lockClient.query('SELECT pg_advisory_lock($1)', [4248])
  try {
  const seedDemo = r('SEED_DEMO_DATA') === 'true'
  console.log(`[seed] Starting (demo data: ${seedDemo})`)

  const { org } = await seedCore()

  if (seedDemo) {
    await seedDemoData(org.id)
  }

  console.log('[seed] Done.')
  } finally {
    await lockClient.query('SELECT pg_advisory_unlock($1)', [4248])
    lockClient.release()
  }
}

main()
  .catch((e) => {
    console.error('[seed] Error:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
    await pool.end()
  })
