// Starts a throwaway MongoDB replica set (supports transactions) for local testing and e2e runs.
// Usage: node scripts/test-db.mjs  → prints the connection string and keeps running.
import { MongoMemoryReplSet } from 'mongodb-memory-server'

const rs = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' }, instanceOpts: [{ port: Number(process.env.TEST_DB_PORT || 27099) }] })
const uri = rs.getUri()
console.log(`MONGODB_URI=${uri}`)
const stop = async () => {
  await rs.stop()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
setInterval(() => {}, 1 << 30)
