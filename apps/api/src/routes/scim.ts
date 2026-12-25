import { timingSafeEqual } from 'crypto'
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../lib/prisma.js'
import { GlobalRole } from '@roomer/shared'
import { cancelFutureBookingsForUser, cancelQueueEntriesForUser, releaseAssetAssignmentsForUser } from '../lib/queue.js'
import { lockSuperAdminGuard, wouldRemoveLastActiveSuperAdmin } from '../lib/group-mapping.js'
import { dispatchWebhook } from '../lib/webhook.js'
import { recordManagerRef, resolveManagerForUser } from '../lib/manager.js'
import { findOrCreateDepartment } from '../lib/department.js'
import { recordAuditLog } from '../lib/audit.js'
import {
  userToScim, groupToScim, scimError, listResponse, parseScimFilter,
  applyUserPatchOps, applyGroupPatchOps, hashScimToken, coerceScimActive, lockScimEmail, lockScimGroupName,
  SCIM_SCHEMAS, memberIds, type GroupPatch,
} from '../lib/scim-helpers.js'
import { env } from '../env.js'

/**
 * True when membership of this group confers elevated privilege — either a
 * SUPER_ADMIN globalRole or a BUILDING_ADMIN/FLOOR_MANAGER GroupResourceRole.
 *
 * The SCIM bearer token is a narrower credential than SUPER_ADMIN (meant for
 * directory-driven sync of ordinary users and access groups), but nothing
 * upstream of this check restricts which group ids a PATCH can target. Group
 * membership for privileged groups is read live by isBuildingManagerForBuilding/
 * isFloorManagerForFloor (see requireRole.ts), so without this guard a leaked
 * or over-scoped SCIM token could grant building/floor admin — or even
 * SUPER_ADMIN — by adding an arbitrary user id to a group a real admin
 * configured as privileged via the human-facing (SUPER_ADMIN-gated) UI.
 */
async function isGroupPrivileged(groupId: string): Promise<boolean> {
  const group = await prisma.userGroup.findUnique({
    where: { id: groupId },
    select: { globalRole: true, _count: { select: { groupResourceRoles: true } } },
  })
  if (!group) return false
  return group.globalRole === GlobalRole.SUPER_ADMIN || group._count.groupResourceRoles > 0
}

/**
 * Same reasoning as isGroupPrivileged, applied to the user record itself —
 * true when this user is a SUPER_ADMIN or holds any BUILDING_ADMIN/
 * FLOOR_MANAGER role, whether granted individually (UserResourceRole) or
 * through membership of a privileged group.
 *
 * SSO account-linking (findOrCreateSsoUser, auth-enterprise.ts) matches
 * purely by email, and refuses to link only when the existing account has
 * a local password or a conflicting externalId. Without this guard, a SCIM
 * PUT/PATCH — a narrower credential than SUPER_ADMIN, meant for
 * directory-driven sync of ordinary users — could repoint a privileged,
 * SSO-provisioned account's email to one the attacker controls and clear
 * its externalId, then have the attacker log in via OIDC/SAML and get
 * silently linked into that account, inheriting its role. Verified: this
 * was exploitable end-to-end before this guard existed.
 */
async function isUserPrivileged(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      globalRole: true,
      _count: {
        select: {
          resourceRoles: true,
          groupMemberships: {
            where: { group: { OR: [{ globalRole: GlobalRole.SUPER_ADMIN }, { groupResourceRoles: { some: {} } }] } },
          },
        },
      },
    },
  })
  if (!user) return false
  return user.globalRole === GlobalRole.SUPER_ADMIN || user._count.resourceRoles > 0 || user._count.groupMemberships > 0
}


const SCIM_CONTENT_TYPE = 'application/scim+json'

// Bounded, linear-time check (no backtracking). Applied to every write path
// that can set a user's email (POST/PUT/PATCH) — PUT and PATCH originally
// only validated this on create, so a SCIM client could set an *existing*
// user's email to an arbitrary malformed string. Since SSO login resolves
// the Roomer account by email (see findOrCreateSsoUser in auth-enterprise.ts),
// an unvalidated email change is also a latent account-identity issue, not
// just a data-quality one — whoever can authenticate as that address at the
// IdP inherits whatever this account already has.
const SCIM_EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,64}$/
function isValidScimEmail(email: string): boolean {
  return email.length <= 254 && SCIM_EMAIL_REGEX.test(email)
}

// EnterpriseUser's `manager` sub-attribute is an object ({ value, $ref,
// displayName }) per RFC 7643 §4.1.2, not a plain string like department;
// accept a bare string too since not every IdP is spec-strict about it.
function extractScimManagerRef(enterpriseExt: Record<string, unknown> | undefined): string | undefined {
  const mgr = enterpriseExt?.manager
  if (typeof mgr === 'string') return mgr.trim() || undefined
  if (mgr && typeof mgr === 'object' && typeof (mgr as Record<string, unknown>).value === 'string') {
    return ((mgr as Record<string, unknown>).value as string).trim() || undefined
  }
  return undefined
}

async function scimAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = request.headers.authorization
  if (!auth?.startsWith('Bearer ')) {
    reply.status(401).header('Content-Type', SCIM_CONTENT_TYPE)
      .send(scimError(401, 'Bearer token required'))
    return
  }
  const cfg = await prisma.scimConfig.findFirst()
  if (!cfg?.enabled || !cfg.tokenHash) {
    reply.status(401).header('Content-Type', SCIM_CONTENT_TYPE)
      .send(scimError(401, 'SCIM provisioning is not enabled'))
    return
  }
  const provided = Buffer.from(hashScimToken(auth.slice(7)))
  const expected = Buffer.from(cfg.tokenHash)
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    reply.status(401).header('Content-Type', SCIM_CONTENT_TYPE)
      .send(scimError(401, 'Invalid bearer token'))
    return
  }
}

const userSelect = {
  id: true, email: true, displayName: true,
  accountStatus: true, externalId: true, createdAt: true, updatedAt: true,
  department: { select: { name: true } },
}

// ─── Discovery ────────────────────────────────────────────────────────────────

function registerDiscovery(fastify: FastifyInstance): void {
  fastify.get('/ServiceProviderConfig', { preHandler: [scimAuth] }, async (_req, reply) => {
    reply.header('Content-Type', SCIM_CONTENT_TYPE).send({
      schemas: [SCIM_SCHEMAS.SPC],
      patch: { supported: true },
      bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
      filter: { supported: true, maxResults: 200 },
      changePassword: { supported: false },
      sort: { supported: false },
      etag: { supported: false },
      authenticationSchemes: [{
        type: 'oauthbearertoken',
        name: 'OAuth Bearer Token',
        description: 'Authentication via bearer token configured in Admin → Settings → SCIM',
      }],
      meta: {
        resourceType: 'ServiceProviderConfig',
        location: `${env.API_PUBLIC_URL}/scim/v2/ServiceProviderConfig`,
      },
    })
  })

  fastify.get('/ResourceTypes', { preHandler: [scimAuth] }, async (_req, reply) => {
    reply.header('Content-Type', SCIM_CONTENT_TYPE).send(listResponse([
      {
        schemas: [SCIM_SCHEMAS.RESOURCE_TYPE],
        id: 'User', name: 'User', endpoint: '/Users',
        description: 'User accounts',
        schema: SCIM_SCHEMAS.USER,
        meta: { resourceType: 'ResourceType', location: `${env.API_PUBLIC_URL}/scim/v2/ResourceTypes/User` },
      },
      {
        schemas: [SCIM_SCHEMAS.RESOURCE_TYPE],
        id: 'Group', name: 'Group', endpoint: '/Groups',
        description: 'User groups',
        schema: SCIM_SCHEMAS.GROUP,
        meta: { resourceType: 'ResourceType', location: `${env.API_PUBLIC_URL}/scim/v2/ResourceTypes/Group` },
      },
    ], 2, 1))
  })

  fastify.get('/Schemas', { preHandler: [scimAuth] }, async (_req, reply) => {
    reply.header('Content-Type', SCIM_CONTENT_TYPE).send(listResponse([
      { schemas: [SCIM_SCHEMAS.SCHEMA], id: SCIM_SCHEMAS.USER, name: 'User', description: 'User Account', attributes: [] },
      { schemas: [SCIM_SCHEMAS.SCHEMA], id: SCIM_SCHEMAS.GROUP, name: 'Group', description: 'Group', attributes: [] },
      { schemas: [SCIM_SCHEMAS.SCHEMA], id: SCIM_SCHEMAS.ENTERPRISE_USER, name: 'EnterpriseUser', description: 'Enterprise User', attributes: [] },
    ], 3, 1))
  })
}

// ─── Users ────────────────────────────────────────────────────────────────────

function registerUsers(fastify: FastifyInstance): void {
  // GET /Users — list or filter
  fastify.get('/Users', { preHandler: [scimAuth] }, async (request, reply) => {
    const q = request.query as { filter?: string; startIndex?: string; count?: string }
    const startIndex = Math.max(1, parseInt(q.startIndex ?? '1', 10))
    const count = Math.min(200, Math.max(1, parseInt(q.count ?? '20', 10)))
    const skip = startIndex - 1

    const parsed = parseScimFilter(q.filter)
    let where: Record<string, unknown> = {}
    if (parsed) {
      // Case-insensitive, same reasoning as the login/SSO/manager-link lookups
      // elsewhere in this codebase: email isn't normalised to lowercase on
      // every creation path, so an IdP sending different casing than however
      // the account is actually stored (e.g. Entra's directory casing vs. an
      // admin-created local account) would otherwise miss the existing user —
      // provisioning idempotency checks like Entra's pre-create existence probe
      // rely on this filter finding the account it already made.
      if (parsed.attr === 'userName' || parsed.attr === 'email') where = { email: { equals: parsed.value, mode: 'insensitive' } }
      else if (parsed.attr === 'externalId') where = { externalId: parsed.value }
      else if (parsed.attr === 'displayName') where = { displayName: { contains: parsed.value, mode: 'insensitive' } }
      // An attribute this doesn't know how to evaluate must not fall through
      // to "no filter" — that silently returns the full unfiltered list as if
      // the caller's filter matched everything, which is backwards for an
      // IdP's pre-create existence probe (a false "nothing found" causes a
      // duplicate; this direction just under-reports on an attribute this
      // endpoint was never asked to support).
      else where = { id: { in: [] } }
    } else if (q.filter !== undefined) {
      // A filter string was actually supplied but didn't match this parser's
      // grammar at all (an operator besides eq, a compound and/or, bracketed
      // sub-filters) — same reasoning as the unrecognized-attribute case just
      // above, and the exact bug that case's own comment was guarding
      // against: parseScimFilter returns null for both "no filter given" and
      // "filter given but unparseable", and this branch was the one place
      // that distinction got lost, silently treating an unparseable filter
      // as "no filter" and returning the entire directory as if it matched.
      where = { id: { in: [] } }
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({ where, skip, take: count, select: userSelect, orderBy: { createdAt: 'asc' } }),
      prisma.user.count({ where }),
    ])

    reply.header('Content-Type', SCIM_CONTENT_TYPE)
      .send(listResponse(users.map(userToScim), total, startIndex))
  })

  // POST /Users — create user
  fastify.post('/Users', { preHandler: [scimAuth] }, async (request, reply) => {
    const body = request.body as Record<string, unknown>
    const email = (body.userName as string) ?? ((body.emails as Array<{ value: string }>)?.[0]?.value)
    const displayName = (body.displayName as string) ?? email
    const externalId = body.externalId as string | undefined
    // SCIM defaults `active` to true when omitted entirely, but a value that
    // IS present and isn't recognisably a boolean (see coerceScimActive) must
    // be rejected rather than silently treated as active — a naive
    // `body.active !== false` check let the STRING "false" (sent by some
    // real-world IdPs despite the spec requiring a JSON boolean) create the
    // account as ACTIVE instead of BLOCKED.
    if (body.active !== undefined && coerceScimActive(body.active) === undefined) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(400, 'active must be a boolean'))
    }
    const active = body.active === undefined ? true : coerceScimActive(body.active)!
    const enterpriseExt = body[SCIM_SCHEMAS.ENTERPRISE_USER] as Record<string, unknown> | undefined
    const incomingDeptName = typeof enterpriseExt?.department === 'string' ? enterpriseExt.department.trim() : undefined
    const managerRef = extractScimManagerRef(enterpriseExt)

    if (!email) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(400, 'userName is required'))
    }

    if (!isValidScimEmail(email)) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(400, 'userName must be a valid email address'))
    }

    let departmentId: string | undefined
    if (incomingDeptName) {
      const org = await prisma.organisation.findFirst({ select: { id: true } })
      if (org) {
        const dept = await findOrCreateDepartment(org.id, incomingDeptName)
        departmentId = dept.id
      }
    }

    // The case-insensitive collision check and the create itself run inside
    // one transaction, holding a per-email advisory lock — email's DB unique
    // constraint is case-sensitive, so without a lock two concurrent creates
    // for emails differing only by case (e.g. "Bob@x.com" vs "bob@x.com")
    // can both pass this findFirst before either commits, leaving two live
    // accounts that every case-insensitive lookup elsewhere (login, SSO,
    // this same check) can no longer tell apart. See lockScimEmail.
    let user
    try {
      user = await prisma.$transaction(async (tx) => {
        await lockScimEmail(tx, email)
        const existing = await tx.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } })
        if (existing) throw Object.assign(new Error('EMAIL_TAKEN'), { code: 'EMAIL_TAKEN' })
        // externalId has no DB unique constraint (only an index), so unlike
        // email this isn't enforced at the database level at all — without
        // this check, an IdP-side identity recreation (a rehire flow, or a
        // misbehaving connector) pushing a create with an externalId that
        // already belongs to a different user creates a second live account
        // sharing that external identity. manager.ts's manager-ref
        // resolution matches by externalId and has no way to know which of
        // two such accounts is "the" one, making manager linking
        // non-deterministic between them.
        if (externalId) {
          const externalIdTaken = await tx.user.findFirst({ where: { externalId }, select: { id: true } })
          if (externalIdTaken) throw Object.assign(new Error('EXTERNAL_ID_TAKEN'), { code: 'EXTERNAL_ID_TAKEN' })
        }
        return tx.user.create({
          data: {
            email,
            displayName,
            externalId: externalId ?? null,
            accountStatus: active ? 'ACTIVE' : 'BLOCKED',
            provider: 'OIDC',
            ...(departmentId ? { departmentId } : {}),
          },
          select: userSelect,
        })
      })
    } catch (err) {
      if ((err as { code?: string })?.code === 'EMAIL_TAKEN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, `User ${email} already exists`))
      }
      if ((err as { code?: string })?.code === 'EXTERNAL_ID_TAKEN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, `externalId ${externalId} already belongs to a different user`))
      }
      throw err
    }
    // Same manager-attribute handling LDAP/OIDC/SAML already do on login —
    // SCIM's own department handling above had no equivalent asymmetry, but
    // manager did: recordManagerRef stores the raw ref for later fuzzy
    // matching, resolveManagerForUser both resolves this user's own manager
    // now (if already provisioned) and picks up any existing users whose
    // pending forward reference points at this one.
    if (managerRef) {
      await recordManagerRef(user.id, managerRef)
    }
    await resolveManagerForUser(user.id)
    // SCIM never sets globalRole (not part of its data model) — provisioned
    // users always start at the schema default, GlobalRole.USER, same as the
    // admin-console create route this mirrors (users.ts POST /).
    dispatchWebhook('user.created', { id: user.id, email: user.email, displayName: user.displayName, globalRole: GlobalRole.USER }).catch(() => {})
    // actorId: null and a scim_-prefixed action distinguish IdP-driven
    // provisioning from a human admin using the console (users.ts POST /) —
    // both create a User row, but the provenance matters to a reviewer.
    await recordAuditLog(prisma, {
      actorId: null,
      action: 'user.scim_created',
      resourceType: 'User',
      resourceId: user.id,
      after: { email: user.email, displayName: user.displayName, externalId: user.externalId },
      ipAddress: request.ip,
    }, request.log)

    reply.status(201).header('Content-Type', SCIM_CONTENT_TYPE).send(userToScim(user))
  })

  // GET /Users/:id
  fastify.get('/Users/:id', { preHandler: [scimAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = await prisma.user.findUnique({ where: { id }, select: userSelect })
    if (!user) {
      return reply.status(404).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(404, `User ${id} not found`))
    }
    reply.header('Content-Type', SCIM_CONTENT_TYPE).send(userToScim(user))
  })

  // PUT /Users/:id — full replace (Entra uses PATCH but some clients send PUT)
  fastify.put('/Users/:id', { preHandler: [scimAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    if (await isUserPrivileged(id)) {
      return reply.status(403).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(403, 'Cannot modify a privileged user via SCIM — use the admin UI'))
    }
    const body = request.body as Record<string, unknown>
    const email = (body.userName as string) ?? ((body.emails as Array<{ value: string }>)?.[0]?.value)
    const displayName = body.displayName as string | undefined
    const externalId = body.externalId as string | undefined
    // See POST /Users — a value present but not recognisably a boolean (e.g.
    // the string "false", which some real-world IdPs send despite the spec
    // requiring a JSON boolean) must be rejected, not silently truthy-cast to
    // ACTIVE.
    if (body.active !== undefined && coerceScimActive(body.active) === undefined) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(400, 'active must be a boolean'))
    }
    const active = coerceScimActive(body.active)
    const enterpriseExt = body[SCIM_SCHEMAS.ENTERPRISE_USER] as Record<string, unknown> | undefined
    const incomingDeptName = typeof enterpriseExt?.department === 'string' ? enterpriseExt.department.trim() : undefined
    const managerRef = extractScimManagerRef(enterpriseExt)

    if (email && !isValidScimEmail(email)) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(400, 'userName must be a valid email address'))
    }
    let departmentId: string | null | undefined
    if (incomingDeptName) {
      const org = await prisma.organisation.findFirst({ select: { id: true } })
      if (org) {
        const dept = await findOrCreateDepartment(org.id, incomingDeptName)
        departmentId = dept.id
      }
    } else if (incomingDeptName === '') {
      departmentId = null
    }

    try {
      const user = await prisma.$transaction(async (tx) => {
        if (email) {
          // The collision check and the update itself now run inside the
          // same transaction, holding a per-email advisory lock first —
          // email's DB unique constraint is case-sensitive, but every lookup
          // that matters (login, SSO, this same SCIM upsert path) matches
          // case-insensitively. Without the lock, two concurrent renames to
          // emails differing only by case (e.g. "Bob@x.com" vs "bob@x.com")
          // can both pass this check before either commits, leaving two
          // accounts those case-insensitive lookups can no longer tell
          // apart. A same-case collision is still a real P2002 the generic
          // catch below reports as 404 — this only closes the
          // different-case race the DB constraint can't catch on its own.
          await lockScimEmail(tx, email)
          const collision = await tx.user.findFirst({
            where: { email: { equals: email, mode: 'insensitive' }, id: { not: id } },
            select: { id: true },
          })
          if (collision) throw Object.assign(new Error('EMAIL_TAKEN'), { code: 'EMAIL_TAKEN' })
        }
        // See POST /Users — externalId has no DB unique constraint, so this
        // has to be checked explicitly. A PUT is exactly how an IdP-side
        // identity recreation would repoint an existing Roomer user's
        // externalId, and without this check it could collide with a
        // different user's already-provisioned externalId.
        if (externalId) {
          const externalIdTaken = await tx.user.findFirst({ where: { externalId, id: { not: id } }, select: { id: true } })
          if (externalIdTaken) throw Object.assign(new Error('EXTERNAL_ID_TAKEN'), { code: 'EXTERNAL_ID_TAKEN' })
        }
        if (active === false) {
          await lockSuperAdminGuard(tx)
          if (await wouldRemoveLastActiveSuperAdmin(tx, id)) {
            throw Object.assign(new Error('LAST_SUPER_ADMIN'), { code: 'LAST_SUPER_ADMIN' })
          }
        }
        const before = await tx.user.findUnique({ where: { id }, select: userSelect })
        const updated = await tx.user.update({
          where: { id },
          data: {
            ...(email ? { email } : {}),
            ...(displayName ? { displayName } : {}),
            ...(externalId !== undefined ? { externalId } : {}),
            ...(active !== undefined ? { accountStatus: active ? 'ACTIVE' : 'BLOCKED', blockedByLdapSync: false } : {}),
            ...(departmentId !== undefined ? { departmentId } : {}),
          },
          select: userSelect,
        })
        await recordAuditLog(tx, {
          actorId: null,
          action: active === false ? 'user.scim_suspended' : 'user.scim_updated',
          resourceType: 'User',
          resourceId: id,
          before,
          after: { email: updated.email, displayName: updated.displayName, externalId: updated.externalId, accountStatus: updated.accountStatus },
          ipAddress: request.ip,
        }, request.log)
        return updated
      })
      // Same cleanup PATCH and DELETE below already do on this exact transition
      // — without it, a user deactivated via PUT (some SCIM clients send a
      // full-replace PUT rather than a PATCH for offboarding) keeps their
      // future CONFIRMED bookings, queue entries, and permanent desk
      // assignments intact under an account that can no longer log in to
      // release them itself.
      if (active === false) {
        await cancelFutureBookingsForUser(user.id)
        await cancelQueueEntriesForUser(user.id)
        await releaseAssetAssignmentsForUser(user.id)
        dispatchWebhook('user.suspended', { id: user.id, email: user.email }).catch(() => {})
      } else {
        dispatchWebhook('user.updated', { id: user.id, email: user.email, displayName: user.displayName }).catch(() => {})
      }
      if (managerRef !== undefined) {
        await recordManagerRef(user.id, managerRef)
      }
      await resolveManagerForUser(user.id)
      reply.header('Content-Type', SCIM_CONTENT_TYPE).send(userToScim(user))
    } catch (err: unknown) {
      const e = err as { code?: string }
      if (e?.code === 'LAST_SUPER_ADMIN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, 'Cannot deactivate the last active super admin'))
      }
      if (e?.code === 'EMAIL_TAKEN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, `userName ${email} is already in use`))
      }
      if (e?.code === 'EXTERNAL_ID_TAKEN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, `externalId ${externalId} already belongs to a different user`))
      }
      if (e?.code === 'P2025') return reply.status(404).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(404, `User ${id} not found`))
      throw err
    }
  })

  // PATCH /Users/:id — partial update
  fastify.patch('/Users/:id', { preHandler: [scimAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    if (await isUserPrivileged(id)) {
      return reply.status(403).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(403, 'Cannot modify a privileged user via SCIM — use the admin UI'))
    }
    const body = request.body as { Operations?: Array<{ op: string; path?: string; value?: unknown }> }
    const ops = body.Operations ?? []

    const { departmentName, managerRef, ...userPatch } = applyUserPatchOps(ops)
    if (Object.keys(userPatch).length === 0 && !departmentName && !managerRef) {
      const user = await prisma.user.findUnique({ where: { id }, select: userSelect })
      if (!user) return reply.status(404).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(404, `User ${id} not found`))
      return reply.header('Content-Type', SCIM_CONTENT_TYPE).send(userToScim(user))
    }

    if (userPatch.email && !isValidScimEmail(userPatch.email)) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(400, 'userName must be a valid email address'))
    }
    let departmentId: string | undefined
    if (departmentName) {
      const org = await prisma.organisation.findFirst({ select: { id: true } })
      if (org) {
        const dept = await findOrCreateDepartment(org.id, departmentName)
        departmentId = dept.id
      }
    }

    try {
      const user = await prisma.$transaction(async (tx) => {
        if (userPatch.email) {
          // Same case-insensitive collision race PUT closes, for the same
          // reason — moved inside the transaction and behind a per-email
          // advisory lock so a concurrent rename to the same (case-
          // insensitive) email can't pass this check before either commits.
          await lockScimEmail(tx, userPatch.email)
          const collision = await tx.user.findFirst({
            where: { email: { equals: userPatch.email, mode: 'insensitive' }, id: { not: id } },
            select: { id: true },
          })
          if (collision) throw Object.assign(new Error('EMAIL_TAKEN'), { code: 'EMAIL_TAKEN' })
        }
        // See POST /Users — externalId has no DB unique constraint, so this
        // has to be checked explicitly rather than relying on a P2002.
        if (userPatch.externalId) {
          const externalIdTaken = await tx.user.findFirst({
            where: { externalId: userPatch.externalId, id: { not: id } },
            select: { id: true },
          })
          if (externalIdTaken) throw Object.assign(new Error('EXTERNAL_ID_TAKEN'), { code: 'EXTERNAL_ID_TAKEN' })
        }
        if (userPatch.accountStatus === 'BLOCKED') {
          await lockSuperAdminGuard(tx)
          if (await wouldRemoveLastActiveSuperAdmin(tx, id)) {
            throw Object.assign(new Error('LAST_SUPER_ADMIN'), { code: 'LAST_SUPER_ADMIN' })
          }
        }
        const before = await tx.user.findUnique({ where: { id }, select: userSelect })
        const updated = await tx.user.update({
          where: { id },
          data: {
            ...userPatch,
            ...(userPatch.accountStatus ? { blockedByLdapSync: false } : {}),
            ...(departmentId !== undefined ? { departmentId } : {}),
          },
          select: userSelect,
        })
        await recordAuditLog(tx, {
          actorId: null,
          action: userPatch.accountStatus === 'BLOCKED' ? 'user.scim_suspended' : 'user.scim_updated',
          resourceType: 'User',
          resourceId: id,
          before,
          after: { email: updated.email, displayName: updated.displayName, externalId: updated.externalId, accountStatus: updated.accountStatus },
          ipAddress: request.ip,
        }, request.log)
        return updated
      })
      if (userPatch.accountStatus === 'BLOCKED') {
        await cancelFutureBookingsForUser(user.id)
        await cancelQueueEntriesForUser(user.id)
        await releaseAssetAssignmentsForUser(user.id)
        dispatchWebhook('user.suspended', { id: user.id, email: user.email }).catch(() => {})
      } else {
        dispatchWebhook('user.updated', { id: user.id, email: user.email, displayName: user.displayName }).catch(() => {})
      }
      if (managerRef) {
        await recordManagerRef(user.id, managerRef)
        await resolveManagerForUser(user.id)
      }
      reply.header('Content-Type', SCIM_CONTENT_TYPE).send(userToScim(user))
    } catch (err: unknown) {
      const e = err as { code?: string }
      if (e?.code === 'LAST_SUPER_ADMIN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, 'Cannot deactivate the last active super admin'))
      }
      if (e?.code === 'EMAIL_TAKEN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, `userName ${userPatch.email} is already in use`))
      }
      if (e?.code === 'EXTERNAL_ID_TAKEN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, `externalId ${userPatch.externalId} already belongs to a different user`))
      }
      if (e?.code === 'P2025') return reply.status(404).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(404, `User ${id} not found`))
      throw err
    }
  })

  // DELETE /Users/:id — deprovision
  fastify.delete('/Users/:id', { preHandler: [scimAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    // Same guard as PUT/PATCH above (see isUserPrivileged's doc comment) —
    // a SCIM DELETE sets accountStatus: 'BLOCKED', functionally identical to
    // a PATCH with active:false, which is explicitly forbidden for a
    // privileged user three handlers up. Without this, a leaked/over-scoped
    // SCIM token could deprovision any BUILDING_ADMIN/FLOOR_MANAGER or
    // non-last SUPER_ADMIN outright via this one unguarded path.
    if (await isUserPrivileged(id)) {
      return reply.status(403).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(403, 'Cannot modify a privileged user via SCIM — use the admin UI'))
    }

    try {
      const user = await prisma.$transaction(async (tx) => {
        await lockSuperAdminGuard(tx)
        if (await wouldRemoveLastActiveSuperAdmin(tx, id)) {
          throw Object.assign(new Error('LAST_SUPER_ADMIN'), { code: 'LAST_SUPER_ADMIN' })
        }
        const before = await tx.user.findUnique({ where: { id }, select: { accountStatus: true } })
        const updated = await tx.user.update({ where: { id }, data: { accountStatus: 'BLOCKED', blockedByLdapSync: false }, select: { id: true, email: true } })
        await recordAuditLog(tx, {
          actorId: null,
          action: 'user.scim_deprovisioned',
          resourceType: 'User',
          resourceId: id,
          before,
          after: { accountStatus: 'BLOCKED' },
          ipAddress: request.ip,
        }, request.log)
        return updated
      })
      await cancelFutureBookingsForUser(id)
      await cancelQueueEntriesForUser(id)
      await releaseAssetAssignmentsForUser(id)
      dispatchWebhook('user.suspended', { id: user.id, email: user.email }).catch(() => {})
      reply.status(204).send()
    } catch (err: unknown) {
      const e = err as { code?: string }
      if (e?.code === 'LAST_SUPER_ADMIN') {
        return reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE)
          .send(scimError(409, 'Cannot deactivate the last active super admin'))
      }
      if (e?.code === 'P2025') return reply.status(404).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(404, `User ${id} not found`))
      throw err
    }
  })
}

// ─── Groups ───────────────────────────────────────────────────────────────────

function registerGroups(fastify: FastifyInstance): void {
  const groupSelect = { id: true, name: true, createdAt: true, updatedAt: true }

  // GET /Groups — list or filter
  fastify.get('/Groups', { preHandler: [scimAuth] }, async (request, reply) => {
    const q = request.query as { filter?: string; startIndex?: string; count?: string; excludedAttributes?: string }
    const startIndex = Math.max(1, parseInt(q.startIndex ?? '1', 10))
    const count = Math.min(200, Math.max(1, parseInt(q.count ?? '20', 10)))
    const excludeMembers = q.excludedAttributes?.includes('members') ?? false

    const parsed = parseScimFilter(q.filter)
    let where: Record<string, unknown> = {}
    if (parsed) {
      // Case-insensitive, matching the analogous userName/email filter above
      // — an IdP's own pre-create existence probe (e.g. Entra ID checking
      // `displayName eq "marketing"` before deciding whether to POST) must
      // find an existing "Marketing" group regardless of case, or it will
      // conclude none exists and create a duplicate. See lockScimGroupName.
      if (parsed.attr === 'displayName') where = { name: { equals: parsed.value, mode: 'insensitive' } }
      else if (parsed.attr === 'externalId') where = { id: parsed.value }
      // See the same guard on GET /Users — an unsupported attribute (e.g.
      // `members eq`) must not fall through to "no filter" and return every
      // group unfiltered.
      else where = { id: { in: [] } }
    } else if (q.filter !== undefined) {
      // Same gap as GET /Users — a filter that doesn't match this parser's
      // grammar at all (not just an unrecognized attribute) also mustn't
      // silently mean "no filter, return everything."
      where = { id: { in: [] } }
    }

    const org = await prisma.organisation.findFirst({ select: { id: true } })
    if (org) where = { ...where, organisationId: org.id }

    const [groups, total] = await Promise.all([
      prisma.userGroup.findMany({
        where,
        skip: startIndex - 1,
        take: count,
        select: {
          ...groupSelect,
          members: excludeMembers ? false : { select: { user: { select: { id: true, email: true } } } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.userGroup.count({ where }),
    ])

    const resources = groups.map((g) => {
      const membersRaw = (g as Record<string, unknown>).members as Array<{ user: { id: string; email: string } }> | undefined
      const members = excludeMembers ? null : membersRaw?.map((m) => ({ id: m.user.id, email: m.user.email })) ?? []
      return groupToScim(g, members)
    })

    reply.header('Content-Type', SCIM_CONTENT_TYPE)
      .send(listResponse(resources, total, startIndex))
  })

  // POST /Groups — create group
  fastify.post('/Groups', { preHandler: [scimAuth] }, async (request, reply) => {
    const body = request.body as { displayName?: string }
    if (!body.displayName) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(400, 'displayName is required'))
    }

    const org = await prisma.organisation.findFirst({ select: { id: true } })
    if (!org) return reply.status(500).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(500, 'No organisation'))

    // Case-insensitive collision check under an advisory lock, same pattern
    // and same reasoning as POST /Users' email check above — the DB unique
    // constraint on UserGroup.name is exact-match only, so without the lock
    // two concurrent creates for names differing only by case can both pass
    // a plain findFirst before either commits. See lockScimGroupName.
    try {
      const group = await prisma.$transaction(async (tx) => {
        await lockScimGroupName(tx, body.displayName!)
        const existing = await tx.userGroup.findFirst({
          where: { organisationId: org.id, name: { equals: body.displayName!, mode: 'insensitive' } },
          select: { id: true },
        })
        if (existing) throw Object.assign(new Error('GROUP_NAME_TAKEN'), { code: 'GROUP_NAME_TAKEN' })
        return tx.userGroup.create({
          data: { name: body.displayName!, organisationId: org.id },
          select: groupSelect,
        })
      })
      await recordAuditLog(prisma, {
        actorId: null,
        action: 'user_group.scim_created',
        resourceType: 'UserGroup',
        resourceId: group.id,
        after: { name: group.name },
        ipAddress: request.ip,
      }, request.log)
      reply.status(201).header('Content-Type', SCIM_CONTENT_TYPE).send(groupToScim(group, []))
    } catch (err) {
      const code = (err as { code?: string })?.code
      // GROUP_NAME_TAKEN is the expected path (the check above); P2002 is a
      // defensive fallback matching groups.ts/departments.ts's own belt-and-
      // suspenders pattern, not one this lock should actually let happen.
      if (code === 'GROUP_NAME_TAKEN' || code === 'P2002') {
        reply.status(409).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(409, `Group ${body.displayName} already exists`))
        return
      }
      throw err
    }
  })

  // GET /Groups/:id
  fastify.get('/Groups/:id', { preHandler: [scimAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const q = request.query as { excludedAttributes?: string }
    const excludeMembers = q.excludedAttributes?.includes('members') ?? false

    const group = await prisma.userGroup.findUnique({
      where: { id },
      select: {
        ...groupSelect,
        members: excludeMembers ? false : { select: { user: { select: { id: true, email: true } } } },
      },
    })
    if (!group) {
      return reply.status(404).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(404, `Group ${id} not found`))
    }

    const membersRaw = (group as Record<string, unknown>).members as Array<{ user: { id: string; email: string } }> | undefined
    const members = excludeMembers ? null : membersRaw?.map((m) => ({ id: m.user.id, email: m.user.email })) ?? []
    reply.header('Content-Type', SCIM_CONTENT_TYPE).send(groupToScim(group, members))
  })

  // Renames a group and changes its members, for PATCH and PUT alike. Returns
  // the SCIM error to send, or null once everything is applied.
  const updateGroup = async (
    id: string,
    patch: GroupPatch,
    request: FastifyRequest,
  ): Promise<ReturnType<typeof scimError> | null> => {
    const group = await prisma.userGroup.findUnique({
      where: { id },
      select: { ...groupSelect, members: patch.replaceMemberIds !== null ? { select: { userId: true } } : false },
    })
    if (!group) {
      return scimError(404, `Group ${id} not found`)
    }

    // A "replace members" op carries the complete new membership, not an
    // addition — diff it against current membership here (applyGroupPatchOps
    // has no DB access to do this itself) so a member dropped from the IdP's
    // canonical list during a full-sync PATCH is actually removed, not just
    // left in place because no explicit "remove" op named them individually.
    if (patch.replaceMemberIds !== null) {
      const currentMemberIds = new Set(
        ((group as { members?: Array<{ userId: string }> }).members ?? []).map((m) => m.userId),
      )
      const newMemberIds = new Set(patch.replaceMemberIds)
      for (const userId of patch.replaceMemberIds) {
        if (!currentMemberIds.has(userId)) patch.addMemberIds.push(userId)
      }
      for (const userId of currentMemberIds) {
        if (!newMemberIds.has(userId)) patch.removeMemberIds.push(userId)
      }
    }

    if ((patch.addMemberIds.length > 0 || patch.removeMemberIds.length > 0) && await isGroupPrivileged(id)) {
      return scimError(403, 'SCIM cannot modify membership of a group that grants admin or manager privileges')
    }

    if (patch.displayName && patch.displayName !== group.name) {
      // Same case-insensitive collision check as POST /Groups above,
      // scoped to this group's org and excluding itself.
      const org = await prisma.organisation.findFirst({ select: { id: true } })
      const nameTaken = org && await prisma.userGroup.findFirst({
        where: { organisationId: org.id, id: { not: id }, name: { equals: patch.displayName, mode: 'insensitive' } },
        select: { id: true },
      })
      if (nameTaken) {
        return scimError(409, `Group ${patch.displayName} already exists`)
      }
      try {
        await prisma.userGroup.update({ where: { id }, data: { name: patch.displayName } })
      } catch (err) {
        if ((err as { code?: string }).code === 'P2002') {
          return scimError(409, `Group ${patch.displayName} already exists`)
        }
        throw err
      }
      await recordAuditLog(prisma, {
        actorId: null,
        action: 'user_group.scim_updated',
        resourceType: 'UserGroup',
        resourceId: id,
        before: { name: group.name },
        after: { name: patch.displayName },
        ipAddress: request.ip,
      }, request.log)
    }
    for (const userId of patch.addMemberIds) {
      const added = await prisma.userGroupMember.upsert({
        where: { groupId_userId: { groupId: id, userId } },
        create: { groupId: id, userId },
        update: {},
      }).catch(() => null) // user may not exist
      if (added) {
        await recordAuditLog(prisma, {
          actorId: null,
          action: 'user_group_member.scim_added',
          resourceType: 'UserGroupMember',
          resourceId: `${id}:${userId}`,
          after: { groupId: id, userId },
          ipAddress: request.ip,
        }, request.log)
      }
    }
    for (const userId of patch.removeMemberIds) {
      const removed = await prisma.userGroupMember.deleteMany({ where: { groupId: id, userId } })
      if (removed.count > 0) {
        await recordAuditLog(prisma, {
          actorId: null,
          action: 'user_group_member.scim_removed',
          resourceType: 'UserGroupMember',
          resourceId: `${id}:${userId}`,
          before: { groupId: id, userId },
          ipAddress: request.ip,
        }, request.log)
      }
    }

    return null
  }

  // PATCH /Groups/:id — add/remove members, rename
  fastify.patch('/Groups/:id', { preHandler: [scimAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const body = request.body as { Operations?: Array<{ op: string; path?: string; value?: unknown }> }
    const error = await updateGroup(id, applyGroupPatchOps(body.Operations ?? []), request)
    if (error) return reply.status(Number(error.status)).header('Content-Type', SCIM_CONTENT_TYPE).send(error)
    reply.status(204).send()
  })

  // PUT /Groups/:id — replace name and members. A request that leaves members
  // out keeps the current ones, which RFC 7644 §3.5.1 allows.
  fastify.put('/Groups/:id', { preHandler: [scimAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const body = (request.body ?? {}) as { displayName?: unknown; members?: unknown }
    if (typeof body.displayName !== 'string' || !body.displayName.trim()) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(400, 'displayName is required'))
    }
    if (body.members !== undefined && !Array.isArray(body.members)) {
      return reply.status(400).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(400, 'members must be a list'))
    }
    const error = await updateGroup(id, {
      displayName: body.displayName,
      addMemberIds: [],
      removeMemberIds: [],
      replaceMemberIds: body.members ? memberIds(body.members) : null,
    }, request)
    if (error) return reply.status(Number(error.status)).header('Content-Type', SCIM_CONTENT_TYPE).send(error)

    const group = await prisma.userGroup.findUnique({
      where: { id },
      select: { ...groupSelect, members: { select: { user: { select: { id: true, email: true } } } } },
    })
    if (!group) {
      return reply.status(404).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(404, `Group ${id} not found`))
    }
    return reply.header('Content-Type', SCIM_CONTENT_TYPE).send(groupToScim(group, group.members.map((m) => m.user)))
  })

  // DELETE /Groups/:id
  fastify.delete('/Groups/:id', { preHandler: [scimAuth] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    if (await isGroupPrivileged(id)) {
      return reply.status(403).header('Content-Type', SCIM_CONTENT_TYPE)
        .send(scimError(403, 'SCIM cannot delete a group that grants admin or manager privileges'))
    }
    try {
      const deleted = await prisma.userGroup.delete({ where: { id } })
      await recordAuditLog(prisma, {
        actorId: null,
        action: 'user_group.scim_deleted',
        resourceType: 'UserGroup',
        resourceId: id,
        before: { name: deleted.name },
        ipAddress: request.ip,
      }, request.log)
      reply.status(204).send()
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') return reply.status(404).header('Content-Type', SCIM_CONTENT_TYPE).send(scimError(404, `Group ${id} not found`))
      throw err
    }
  })
}

// ─── Register ─────────────────────────────────────────────────────────────────

export async function scimRoutes(fastify: FastifyInstance): Promise<void> {
  // Entra ID sends Content-Type: application/scim+json — treat it like JSON
  fastify.addContentTypeParser('application/scim+json', { parseAs: 'string' }, (_req, body, done) => {
    try { done(null, JSON.parse(body as string)) } catch (err) { done(err as Error) }
  })

  registerDiscovery(fastify)
  registerUsers(fastify)
  registerGroups(fastify)
}
