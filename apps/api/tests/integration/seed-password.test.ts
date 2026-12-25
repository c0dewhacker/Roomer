import assert from 'node:assert/strict'
import test from 'node:test'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import bcryptjs from 'bcryptjs'

process.env.ROOMER_SESSION_SECRET ??= 'b2f9a4c18d7e3f506a1b92c8d4e7f305'
process.env.ROOMER_ENCRYPTION_KEY ??= 'a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091'
const { prisma } = await import('../../src/lib/prisma.js')

const apiRoot = fileURLToPath(new URL('../../', import.meta.url))
const email = `${randomUUID()}@example.test`

async function runSeed(password: string): Promise<string> {
  const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'tsx', 'prisma/seed.ts'], {
    cwd: apiRoot,
    env: {
      ...process.env,
      ROOMER_SEED_ADMIN_EMAIL: email,
      ROOMER_SEED_ADMIN_PASSWORD: password,
      ROOMER_SEED_DEMO_DATA: 'false',
    },
  })
  return stdout
}

const adminHash = async () => (await prisma.user.findUniqueOrThrow({ where: { email } })).passwordHash!
const loggedPassword = (output: string) => output.match(/Admin password \(shown once\): (\S+)/)?.[1]

test.after(async () => {
  await prisma.user.deleteMany({ where: { email } })
  await prisma.$disconnect()
})

test('an empty seed password generates and logs a random one', async () => {
  const password = loggedPassword(await runSeed(''))
  assert.ok(password, 'the generated password is logged')
  assert.ok(await bcryptjs.compare(password, await adminHash()))

  // A restart leaves a working password alone.
  assert.equal(loggedPassword(await runSeed('')), undefined)
  assert.ok(await bcryptjs.compare(password, await adminHash()))
})

test('an admin left with a blank password gets a working one', async () => {
  await prisma.user.update({ where: { email }, data: { passwordHash: await bcryptjs.hash('', 4) } })
  await runSeed('chosen-password')
  assert.ok(await bcryptjs.compare('chosen-password', await adminHash()))
})
