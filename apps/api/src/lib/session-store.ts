import ConnectPgSimple from 'connect-pg-simple'
import fastifySession from '@fastify/session'
import type { Pool } from 'pg'

const SESSION_TABLE = 'sessions'

interface StoredSession {
  cookie?: { expires?: Date | string | null }
}

const PgSession = ConnectPgSimple(fastifySession as unknown as Parameters<typeof ConnectPgSimple>[0])

/**
 * connect-pg-simple is written for express-session. Since 11.2,
 * @fastify/session also needs `compareAndSet`, an atomic update that only
 * succeeds while the stored session is still the one the request loaded, so
 * an in-flight request can't bring back a destroyed or regenerated session.
 *
 * Without this override the store inherits @fastify/session's in-memory
 * version, which fails on every save of an existing session.
 */
export class PgSessionStore extends PgSession {
  readonly #pool: Pool

  constructor(pool: Pool) {
    super({ pool, tableName: SESSION_TABLE, createTableIfMissing: true, pruneSessionInterval: 15 * 60 })
    this.#pool = pool
  }

  compareAndSet(
    sessionId: string,
    expectedGeneration: string,
    session: StoredSession,
    callback: (err?: Error) => void,
  ): void {
    this.#replace(sessionId, expectedGeneration, session).then(() => callback(), callback)
  }

  async #replace(sessionId: string, expectedGeneration: string, session: StoredSession): Promise<void> {
    const expires = session.cookie?.expires
    // One statement, so the check and the write can't be split by another
    // request. Sessions saved before 11.2 have no generation and use their ID.
    const { rowCount } = await this.#pool.query(
      `UPDATE "${SESSION_TABLE}"
          SET sess = $1, expire = COALESCE(to_timestamp($2::double precision), expire)
        WHERE sid = $3
          AND expire >= now()
          AND COALESCE(sess->'__fastifySessionMetadata'->>'generation', sid) = $4`,
      [JSON.stringify(session), expires ? new Date(expires).getTime() / 1000 : null, sessionId, expectedGeneration],
    )
    if (rowCount === 0) {
      throw Object.assign(new Error('The session does not exist or has changed'), { code: 'ENOENT' })
    }
  }
}
