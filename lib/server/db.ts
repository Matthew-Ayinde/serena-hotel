import 'server-only'
import { randomBytes } from 'node:crypto'
import { MongoClient, type ClientSession, type Db, type Document, type Filter, type UpdateFilter } from 'mongodb'
import { env } from './env'

type Cache = { client?: MongoClient; promise?: Promise<MongoClient>; txOk?: boolean; indexed?: boolean }
const g = globalThis as unknown as { __mongo?: Cache }
const cache: Cache = (g.__mongo ??= {})

export class ConfigError extends Error {}

export async function getClient() {
  if (cache.client) return cache.client
  if (!env.mongoUri) throw new ConfigError('MONGODB_URI is not set. Add your MongoDB connection string to .env.local.')
  cache.promise ??= new MongoClient(env.mongoUri, {
    maxPoolSize: 10,
    minPoolSize: 0,
    maxIdleTimeMS: 60_000,
    serverSelectionTimeoutMS: 8_000,
    appName: 'serena-hms',
  })
    .connect()
    .then((c) => {
      cache.client = c
      return c
    })
    .catch((e) => {
      cache.promise = undefined
      throw e
    })
  return cache.promise
}

export async function getDb(): Promise<Db> {
  const client = await getClient()
  const db = client.db(env.mongoDb)
  if (!cache.indexed) {
    cache.indexed = true
    ensureIndexes(db).catch((e) => {
      cache.indexed = false
      console.error('[db] index creation failed', e)
    })
  }
  return db
}

/** Collections whose documents carry `_u` (last update) for delta sync. */
export const SYNCED = [
  'roomTypes', 'rooms', 'reservations', 'guests', 'charges', 'payments', 'tasks', 'tickets', 'menu', 'staff',
  'seasons', 'dayRules', 'promos', 'companies', 'requests', 'maintenance', 'groups', 'waitlist', 'services',
  'serviceBookings', 'shifts',
] as const

/**
 * Tombstones expire after 7 days. The TTL index also serves `_u` range queries,
 * so no plain `_u` index is needed. Older databases have a plain `_u_1` index on
 * the same key, which blocks the TTL one: drop it and retry.
 */
async function tombstoneTtl(db: Db) {
  const col = db.collection('tombstones')
  const ttl = () => col.createIndex({ _u: 1 }, { expireAfterSeconds: 7 * 86400, name: 'ttl' })
  try {
    await ttl()
  } catch (e) {
    const code = (e as { code?: number }).code
    if (code !== 85 && code !== 86) throw e
    await col.dropIndex('_u_1').catch(() => undefined)
    await ttl()
  }
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    ...SYNCED.map((c) => db.collection(c).createIndex({ _u: 1 })),
    db.collection('reservations').createIndex({ status: 1, checkOut: 1 }),
    db.collection('reservations').createIndex({ guestId: 1 }),
    db.collection('reservations').createIndex({ code: 1 }, { unique: true }),
    db.collection('reservations').createIndex({ roomId: 1, checkIn: 1 }),
    db.collection('charges').createIndex({ resId: 1 }),
    db.collection('charges').createIndex({ date: 1 }),
    db.collection('payments').createIndex({ resId: 1 }),
    db.collection('payments').createIndex({ date: 1 }),
    db.collection('guests').createIndex({ lastName: 1, firstName: 1 }),
    db.collection('guests').createIndex({ email: 1 }),
    db.collection('guests').createIndex({ phoneKey: 1 }),
    db.collection('staff').createIndex({ email: 1 }, { unique: true }),
    db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('sessions').createIndex({ userId: 1 }),
    db.collection('challenges').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('audit').createIndex({ at: -1 }),
    db.collection('audit').createIndex({ module: 1, at: -1 }),
    db.collection('dailyStats').createIndex({ date: 1 }, { unique: true }),
    tombstoneTtl(db),
    db.collection('movements').createIndex({ stockId: 1, at: -1 }),
    db.collection('tickets').createIndex({ date: 1 }),
  ])
}

export const newId = (prefix = '') => `${prefix}${randomBytes(9).toString('base64url')}`

/** Mongo document → API object (`_id` becomes `id`; internal fields dropped). */
export function out<T>(doc: Document | null | undefined): T {
  if (!doc) return doc as T
  const { _id, _u, _lock, passwordHash, pinHash, phoneKey, ...rest } = doc
  void _u
  void _lock
  void passwordHash
  void pinHash
  void phoneKey
  return { id: _id, ...rest } as T
}

export const outAll = <T>(docs: Document[]) => docs.map((d) => out<T>(d))

/** API object → Mongo document. */
export function into(obj: { id: string } & Record<string, unknown>) {
  const { id, ...rest } = obj
  return { _id: id, ...rest } as Document
}

/* ── Transactions ─────────────────────────────────────────────────────────── */

/** Loose filter type: our ids are strings, which the driver's default typing doesn't expect. */
export type Q = Record<string, unknown>

export interface Tx {
  db: Db
  session?: ClientSession
  touched: Set<string>
  get<T>(coll: string, id: string): Promise<T | null>
  find<T>(coll: string, filter?: Q, opts?: { sort?: Document; limit?: number; projection?: Document }): Promise<T[]>
  count(coll: string, filter?: Q): Promise<number>
  insert<T extends { id: string }>(coll: string, obj: T): Promise<void>
  insertMany<T extends { id: string }>(coll: string, objs: T[]): Promise<void>
  set(coll: string, id: string, fields: object, unset?: string[]): Promise<void>
  update(coll: string, filter: Q, update: UpdateFilter<Document>, many?: boolean): Promise<number>
  remove(coll: string, id: string): Promise<void>
  counter(name: string, start: number): Promise<number>
  lock(coll: string, id: string): Promise<void>
}

function makeTx(db: Db, session?: ClientSession): Tx {
  const touched = new Set<string>()
  const opt = session ? { session } : {}
  const stamp = () => ({ _u: new Date() })
  return {
    db,
    session,
    touched,
    async get<T>(coll: string, id: string) {
      return out<T>(await db.collection(coll).findOne({ _id: id as never }, opt))
    },
    async find<T>(coll: string, filter: Q = {}, o: { sort?: Document; limit?: number; projection?: Document } = {}) {
      let cur = db.collection(coll).find(filter as Filter<Document>, { ...opt, projection: o.projection })
      if (o.sort) cur = cur.sort(o.sort)
      if (o.limit) cur = cur.limit(o.limit)
      return outAll<T>(await cur.toArray())
    },
    async count(coll: string, filter: Q = {}) {
      return db.collection(coll).countDocuments(filter as Filter<Document>, opt)
    },
    async insert(coll, obj) {
      touched.add(coll)
      await db.collection(coll).insertOne({ ...into(obj as never), ...stamp() }, opt)
    },
    async insertMany(coll, objs) {
      if (!objs.length) return
      touched.add(coll)
      const s = stamp()
      await db.collection(coll).insertMany(objs.map((o) => ({ ...into(o as never), ...s })), opt)
    },
    async set(coll, id, fields, unset) {
      touched.add(coll)
      const update: UpdateFilter<Document> = { $set: { ...(fields as Document), ...stamp() } }
      if (unset?.length) update.$unset = Object.fromEntries(unset.map((k) => [k, '']))
      await db.collection(coll).updateOne({ _id: id as never }, update, opt)
    },
    async update(coll, filter, update, many = false) {
      touched.add(coll)
      const u = { ...update, $set: { ...(update.$set ?? {}), ...stamp() } } as UpdateFilter<Document>
      const f = filter as Filter<Document>
      const r = many ? await db.collection(coll).updateMany(f, u, opt) : await db.collection(coll).updateOne(f, u, opt)
      return r.modifiedCount
    },
    async remove(coll, id) {
      touched.add(coll)
      await db.collection(coll).deleteOne({ _id: id as never }, opt)
      await db.collection('tombstones').insertOne({ _id: `${coll}:${id}:${Date.now()}` as never, coll, id, _u: new Date() }, opt)
    },
    async counter(name, start) {
      const r = await db
        .collection<{ _id: string; seq: number }>('counters')
        .findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { ...opt, upsert: true, returnDocument: 'after' })
      const seq = r?.seq ?? 1
      return start + seq - 1
    },
    async lock(coll, id) {
      // Writing the same document makes concurrent transactions conflict, so one retries
      // and re-reads — this is what makes double-booking impossible under load.
      await db.collection(coll).updateOne({ _id: id as never }, { $inc: { _lock: 1 } }, opt)
    },
  }
}

/** Runs `fn` in a multi-document transaction (Atlas). Falls back to plain writes on a standalone server. */
export async function withTx<T>(fn: (tx: Tx) => Promise<T>): Promise<{ result: T; touched: Set<string> }> {
  const client = await getClient()
  const db = await getDb()
  if (cache.txOk !== false) {
    const session = client.startSession()
    try {
      let result!: T
      let touched = new Set<string>()
      await session.withTransaction(
        async () => {
          const tx = makeTx(db, session)
          result = await fn(tx)
          touched = tx.touched
        },
        { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
      )
      cache.txOk = true
      return { result, touched }
    } catch (e) {
      const msg = String((e as Error)?.message ?? '')
      if (/Transaction numbers are only allowed|replica set|IllegalOperation/i.test(msg)) {
        cache.txOk = false
        noTransactions()
      } else {
        throw e
      }
    } finally {
      await session.endSession()
    }
  }
  noTransactions()
  const tx = makeTx(db)
  const result = await fn(tx)
  return { result, touched: tx.touched }
}

/**
 * A standalone MongoDB server has no transactions, so `tx.lock` cannot stop two guests booking the
 * last room at the same moment. Production refuses to run like that; locally it warns once.
 * MONGODB_ALLOW_STANDALONE=1 opts out (a single-user demo, for example).
 */
let warned = false
function noTransactions() {
  const why = 'MongoDB is running without transactions (a standalone server, not a replica set or Atlas), so double bookings cannot be prevented.'
  if (env.isProd && process.env.MONGODB_ALLOW_STANDALONE !== '1') {
    throw new ConfigError(`${why} Use MongoDB Atlas or a replica set, or set MONGODB_ALLOW_STANDALONE=1 to accept the risk.`)
  }
  if (!warned) {
    warned = true
    console.warn(`[db] ${why} Fine for local development only.`)
  }
}
