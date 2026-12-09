import { SAML, ValidateInResponseTo, type CacheProvider } from '@node-saml/node-saml'
import { findAuthConfig, prisma } from './prisma.js'
import type { GroupMapping } from './group-mapping.js'

/**
 * AuthnRequest IDs must be visible across API replicas and consumed once.
 * The database-backed provider also survives a process restart between
 * authorize and callback.
 */
export class DatabaseAuthnRequestCache implements CacheProvider {
  async saveAsync(key: string, value: string): Promise<{ value: string; createdAt: number } | null> {
    const createdAt = Date.now()
    await prisma.samlRequest.deleteMany({ where: { expiresAt: { lt: new Date() } } })
    await prisma.samlRequest.upsert({
      where: { id: key },
      create: { id: key, value, expiresAt: new Date(createdAt + 10 * 60 * 1000) },
      update: { value, expiresAt: new Date(createdAt + 10 * 60 * 1000) },
    })
    return { value, createdAt }
  }

  async getAsync(key: string): Promise<string | null> {
    const row = await prisma.samlRequest.findUnique({ where: { id: key } })
    return row && row.expiresAt > new Date() ? row.value : null
  }

  async removeAsync(key: string | null): Promise<string | null> {
    if (!key) return null
    const rows = await prisma.$queryRaw<Array<{ value: string }>>`
      DELETE FROM "SamlRequest" WHERE id = ${key} AND "expiresAt" > NOW() RETURNING value
    `
    return rows[0]?.value ?? null
  }

  // node-saml 5.2+ calls this once when validating InResponseTo. A separate
  // getAsync/removeAsync pair allows two replicas to accept one response.
  async consumeAsync(key: string): Promise<string | null> {
    return this.removeAsync(key)
  }
}

const samlAuthnRequestCache = new DatabaseAuthnRequestCache()

export interface SamlConfig {
  entryPoint: string
  issuer: string
  cert: string
  callbackUrl: string
  label?: string
  signatureAlgorithm?: 'sha1' | 'sha256' | 'sha512'
  /** SAML attribute name containing group membership (default: groups) */
  groupAttribute?: string
  groupMappings?: GroupMapping[]
  /** Whether the outer SAML response envelope must be signed (default: true) */
  wantAuthnResponseSigned?: boolean
  /** Whether the SAML assertion element must be signed (default: true) */
  wantAssertionsSigned?: boolean
  /** Accepted clock skew in milliseconds for timestamp validation (default: 0) */
  allowClockSkewMs?: number
  /** SAML attribute containing department name (default: department) */
  departmentAttribute?: string
  /** SAML attribute containing the user's manager (email/UPN). Blank = disabled. */
  managerAttribute?: string
}

export async function getSamlConfig(): Promise<SamlConfig | null> {
  const row = await findAuthConfig('SAML')
  if (!row || !row.enabled) return null
  const cfg = row.config as unknown as SamlConfig
  if (!cfg.entryPoint || !cfg.cert || !cfg.callbackUrl) return null
  return cfg
}

export function buildSaml(cfg: SamlConfig): SAML {
  return new SAML({
    entryPoint: cfg.entryPoint,
    issuer: cfg.issuer || 'roomer',
    idpCert: cfg.cert,
    callbackUrl: cfg.callbackUrl,
    signatureAlgorithm: cfg.signatureAlgorithm ?? 'sha256',
    wantAuthnResponseSigned: cfg.wantAuthnResponseSigned ?? true,
    wantAssertionsSigned: cfg.wantAssertionsSigned ?? true,
    acceptedClockSkewMs: cfg.allowClockSkewMs ?? 0,
    // Without this the library defaults to ValidateInResponseTo.never — the
    // AuthnRequest ID sent at /saml/authorize is never recorded or checked
    // against the Response's InResponseTo, so signature/timestamp validation
    // alone still lets a captured, still-unexpired SAMLResponse be replayed
    // to mint a fresh session indefinitely. `always` + the shared cache below
    // tracks and consumes each AuthnRequest ID exactly once.
    validateInResponseTo: ValidateInResponseTo.always,
    cacheProvider: samlAuthnRequestCache,
  })
}

export interface SamlProfile {
  email?: string
  nameID?: string
  displayName?: string
  groups?: string | string[]
  // Common SAML attribute names
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'?: string
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'?: string
  'http://schemas.microsoft.com/identity/claims/displayname'?: string
  'http://schemas.microsoft.com/ws/2008/06/identity/claims/groups'?: string | string[]
  [key: string]: unknown
}

/** Loose but sufficient shape check — this only needs to reject values that
 * are clearly not an email address (an opaque/transient SAML NameID), not
 * fully validate RFC 5322. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function extractEmailFromProfile(profile: SamlProfile): string | null {
  const candidate =
    profile.email ??
    profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] ??
    // Fallback for IdPs configured with an email-format NameID and no
    // separate email attribute — but the NameID format is IdP-configurable
    // and commonly transient/opaque (a random per-session identifier, not an
    // email at all). Without the shape check below, that opaque string flows
    // straight into findOrCreateSsoUser as "the" email: a transient NameID
    // would mint a brand-new bogus user on every single login.
    profile.nameID ??
    null
  return candidate && EMAIL_SHAPE.test(candidate) ? candidate : null
}

export function extractGroupsFromProfile(profile: SamlProfile, groupAttribute?: string): string[] {
  const attr = groupAttribute ?? 'groups'
  const raw = profile[attr] ?? profile['http://schemas.microsoft.com/ws/2008/06/identity/claims/groups']
  if (!raw) return []
  return Array.isArray(raw) ? raw.map(String) : [String(raw)]
}

export function extractDisplayNameFromProfile(profile: SamlProfile): string {
  return (
    profile.displayName ??
    profile['http://schemas.microsoft.com/identity/claims/displayname'] ??
    profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ??
    'SSO User'
  )
}

export function extractDepartmentFromProfile(profile: SamlProfile, attribute?: string): string | null {
  const attr = attribute ?? 'department'
  const val = profile[attr]
  if (typeof val === 'string' && val.trim()) return val.trim()
  const msVal = profile['http://schemas.microsoft.com/identity/claims/department']
  if (typeof msVal === 'string' && msVal.trim()) return msVal.trim()
  return null
}

export function extractManagerFromProfile(profile: SamlProfile, attribute?: string): string | null {
  if (attribute) {
    const val = profile[attribute]
    if (typeof val === 'string' && val.trim()) return val.trim()
  }
  // Common AD FS / Entra manager claim URI.
  const msVal = profile['http://schemas.microsoft.com/ws/2008/06/identity/claims/manager']
  if (typeof msVal === 'string' && msVal.trim()) return msVal.trim()
  return null
}
