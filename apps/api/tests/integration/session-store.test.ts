import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { Pool } from 'pg'
import { PgSessionStore } from '../../src/lib/session-store.js'

const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL })
const store = new PgSessionStore(pool)
const set = promisify(store.set.bind(store)) as (sid: string, sess: unknown) => Promise<void>
const get = promisify(store.get.bind(store)) as (sid: string) => Promise<Record<string, unknown> | undefined>
const destroy = promisify(store.destroy.bind(store)) as (sid: string) => Promise<void>
const compareAndSet = promisify(store.compareAndSet.bind(store))

test.after(async () => { await store.close(); await pool.end() })

const session = (generation: string | undefined, value: string, expires = new Date(Date.now() + 60_000)) => ({
  cookie: { expires },
  value,
  ...(generation ? { __fastifySessionMetadata: { generation } } : {}),
})

test('compareAndSet only replaces the generation it expects', async () => {
  const sid = randomUUID()
  await set(sid, session('one', 'a'))
  await compareAndSet(sid, 'one', session('two', 'b'))
  assert.equal((await get(sid))?.value, 'b')
  await assert.rejects(compareAndSet(sid, 'one', session('one', 'stale')), { code: 'ENOENT' })
  assert.equal((await get(sid))?.value, 'b')
  await destroy(sid)
})

test('compareAndSet never recreates a destroyed or expired session', async () => {
  const sid = randomUUID()
  await assert.rejects(compareAndSet(sid, sid, session(sid, 'a')), { code: 'ENOENT' })
  await set(sid, session(sid, 'a', new Date(Date.now() - 60_000)))
  await assert.rejects(compareAndSet(sid, sid, session(sid, 'b')), { code: 'ENOENT' })
  await destroy(sid)
})

test('compareAndSet treats a session without a generation as its own ID', async () => {
  const sid = randomUUID()
  await set(sid, session(undefined, 'a'))
  await compareAndSet(sid, sid, session('one', 'b'))
  assert.equal((await get(sid))?.value, 'b')
  await destroy(sid)
})

test('only one of several concurrent replacements wins', async () => {
  const sid = randomUUID()
  await set(sid, session('one', 'a'))
  const results = await Promise.allSettled(
    Array.from({ length: 8 }, (_, i) => compareAndSet(sid, 'one', session(`next-${i}`, String(i)))),
  )
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  await destroy(sid)
})
