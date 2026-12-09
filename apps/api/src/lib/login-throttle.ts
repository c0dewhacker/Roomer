import { createHash } from 'node:crypto'
import { prisma } from './prisma.js'

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 10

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

/** Keep failed-attempt storage bounded without changing the live window. */
export async function pruneLoginThrottle(): Promise<void> {
  await prisma.loginThrottle.deleteMany({ where: { windowStartedAt: { lt: new Date(Date.now() - WINDOW_MS) } } })
}
