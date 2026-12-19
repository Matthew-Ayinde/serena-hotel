import { readFileSync } from 'node:fs'
import { MongoClient } from 'mongodb'

function validate(mapping) {
  const values = Object.values(mapping)
  if (values.length !== 34 || new Set(values).size !== 34 ||
      values.some(value => typeof value !== 'string' || !/^\d{8}$/.test(value))) {
    throw Error('Expected 34 distinct eight-digit lock numbers stored as text.')
  }
}

async function main() {
  if (process.env.MONGODB_DB !== 'serena_dev') throw Error('Development database required.')
  const photos = JSON.parse(readFileSync(new URL('../VirtualStore/rooms-photo-review.json', import.meta.url), 'utf8'))
  validate(photos)
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 12000 })
  try {
    const rooms = await client.db('serena_dev').collection('rooms')
      .find({}, { projection: { _id: 0, number: 1, floor: 1 } }).toArray()
    if (rooms.length !== 34 || new Set(rooms.map(room => room.number)).size !== 34 ||
        rooms.some(room => !Object.hasOwn(photos, room.number) || Number(room.number[0]) !== room.floor)) {
      throw Error('Room or floor mismatch.')
    }
    console.log('All 34 rooms and floors match the photo list. Physical lock assignments remain unverified.')
    if (process.argv[2]) {
      const approved = JSON.parse(readFileSync(process.argv[2], 'utf8'))
      validate(approved)
      const differences = rooms.filter(({ number }) => approved[number] !== photos[number])
      console.log('Room numbers requiring review:', differences.map(r => r.number).sort().join(', ') || 'none')
      if (differences.length) process.exitCode = 1
    }
  } finally { await client.close() }
}

main().catch(error => {
  console.error(error.constructor === Error ? error.message : 'Check the local JSON files and database connection. ' + error.name)
  process.exitCode = 1
})
