import { discovery, randomState, randomNonce, randomPKCECodeVerifier, calculatePKCECodeChallenge, type Configuration, ClientSecretPost } from 'openid-client'
import { findAuthConfig } from './prisma.js'
import type { GroupMapping } from './group-mapping.js'
import { decryptStringMaybe } from './encryption.js'

export interface OidcConfig {
  issuerUrl: string
  clientId: string
  clientSecret: string
  redirectUri: string
  scope?: string
  label?: string
  /** JWT/userinfo claim name containing the user's groups (default: groups) */
  groupsClaimName?: string
  /** Userinfo claim name to map to the user's Roomer department. Blank = disabled. */
  departmentClaimName?: string
  /** Userinfo claim name holding the user's manager (email/UPN). Blank = disabled. */
  managerClaimName?: string
  groupMappings?: GroupMapping[]
}

const CACHE_TTL_MS = 60 * 60 * 1000 // 1 hour — forces re-discovery if IdP rotates keys

let cachedConfig: Configuration | null = null
let cachedKey: string | null = null
let cachedAt: number = 0

export async function getOidcClientConfig(): Promise<Configuration | null> {
  const row = await findAuthConfig('OIDC')
  if (!row || !row.enabled) return null

  const cfg = row.config as unknown as OidcConfig
  if (!cfg.issuerUrl || !cfg.clientId || !cfg.clientSecret || !cfg.redirectUri) return null
  // clientSecret is encrypted at rest (enc:v1:…); decryptStringMaybe also
  // transparently passes through legacy plaintext rows saved before this fix.
  cfg.clientSecret = decryptStringMaybe(cfg.clientSecret)

  const cacheExpired = Date.now() - cachedAt > CACHE_TTL_MS
  const cacheKey = JSON.stringify([cfg.issuerUrl, cfg.clientId, cfg.clientSecret])

  if (!cachedConfig || cachedKey !== cacheKey || cacheExpired) {
    cachedConfig = await discovery(
      new URL(cfg.issuerUrl),
      cfg.clientId,
      { client_secret: cfg.clientSecret },
      ClientSecretPost(cfg.clientSecret),
    )
    cachedKey = cacheKey
    cachedAt = Date.now()
  }

  return cachedConfig
}

export function invalidateOidcCache(): void {
  cachedConfig = null
  cachedKey = null
  cachedAt = 0
}

export function generateState(): string {
  return randomState()
}

export function generateNonce(): string {
  return randomNonce()
}

export function generateCodeVerifier(): string {
  return randomPKCECodeVerifier()
}

export function codeChallengeFor(codeVerifier: string): Promise<string> {
  return calculatePKCECodeChallenge(codeVerifier)
}

export async function getOidcConfig(): Promise<OidcConfig | null> {
  const row = await findAuthConfig('OIDC')
  if (!row || !row.enabled) return null
  return row.config as unknown as OidcConfig
}
