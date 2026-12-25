import { createHash } from 'node:crypto'
import { prisma } from './prisma.js'

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 10
/**
 * Failed sign-ins allowed per source IP and window, across all accounts. High
 * enough for the typos of a whole office behind one address, low enough to
 * make guessing passwords across many accounts from one address useless.
 */
export const MAX_IP_FAILURES = 50

function emailHash(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
}

/** Reserve an attempt atomically before password work, across every replica. */
export async function reserveLoginAttempt(email: string): Promise<boolean> {
  const now = new Date()
  const cutoff = new Date(now.getTime() - WINDOW_MS)
  const rows = await prisma.$queryRaw<Array<{ attempts: number }>>`
    INSERT INTO "LoginThrottle" ("emailHash", "attempts", "windowStartedAt")
    VALUES (${emailHash(email)}, 1, ${now})
    ON CONFLICT ("emailHash") DO UPDATE SET
      "attempts" = CASE WHEN "LoginThrottle"."windowStartedAt" < ${cutoff} THEN 1 ELSE LEAST(${MAX_ATTEMPTS + 1}, "LoginThrottle"."attempts" + 1) END,
      "windowStartedAt" = CASE WHEN "LoginThrottle"."windowStartedAt" < ${cutoff} THEN ${now} ELSE "LoginThrottle"."windowStartedAt" END
    RETURNING "attempts"
  `
  return rows[0]!.attempts > MAX_ATTEMPTS
}

export async function clearFailedLogins(email: string): Promise<void> {
  await prisma.loginThrottle.deleteMany({ where: { emailHash: emailHash(email) } })
}

// Shares the LoginThrottle table. The prefix cannot collide with an account
// row, because "ip:…" is not a valid email address.
function ipHash(ip: string): string {
  return createHash('sha256').update(`ip:${ip}`).digest('hex')
}

/** True once this address has used up its failed sign-ins for the window. */
export async function isIpLoginThrottled(ip: string): Promise<boolean> {
  const row = await prisma.loginThrottle.findUnique({ where: { emailHash: ipHash(ip) } })
  return !!row && row.attempts >= MAX_IP_FAILURES && row.windowStartedAt.getTime() >= Date.now() - WINDOW_MS
}

/**
 * Count one failed sign-in against this address. Only failures count, so
 * colleagues signing in correctly never use up each other's allowance.
 */
export async function recordFailedIpLogin(ip: string): Promise<void> {
  const now = new Date()
  const cutoff = new Date(now.getTime() - WINDOW_MS)
  await prisma.$executeRaw`
    INSERT INTO "LoginThrottle" ("emailHash", "attempts", "windowStartedAt")
    VALUES (${ipHash(ip)}, 1, ${now})
    ON CONFLICT ("emailHash") DO UPDATE SET
      "attempts" = CASE WHEN "LoginThrottle"."windowStartedAt" < ${cutoff} THEN 1 ELSE "LoginThrottle"."attempts" + 1 END,
      "windowStartedAt" = CASE WHEN "LoginThrottle"."windowStartedAt" < ${cutoff} THEN ${now} ELSE "LoginThrottle"."windowStartedAt" END
  `
}

/** Keep failed-attempt storage bounded without changing the live window. */
export async function pruneLoginThrottle(): Promise<void> {
  await prisma.loginThrottle.deleteMany({ where: { windowStartedAt: { lt: new Date(Date.now() - WINDOW_MS) } } })
}
