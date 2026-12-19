import { createServer } from 'node:http'
import { probe } from './usb-probe.mjs'

const origin = process.argv[2] || 'http://localhost:3000'
const site = new URL(origin)
if (site.origin !== origin || !(site.protocol === 'https:' || origin === 'http://localhost:3000')) {
  throw Error('Use the exact HTTPS Serena origin without a trailing slash.')
}

let pending
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.headers.host !== '127.0.0.1:47831' || req.headers.origin !== origin ||
      req.url !== '/status' || !['GET','OPTIONS'].includes(req.method)) {
    res.writeHead(403).end()
    return
  }
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Methods', 'GET')
  res.setHeader('Access-Control-Allow-Private-Network', 'true')
  if (req.method === 'OPTIONS') return res.writeHead(204).end()
  try {
    pending ??= probe().finally(() => { pending = undefined })
    const usb = await pending
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ usb }))
  } catch {
    res.writeHead(503).end()
  }
})
server.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? 'Another helper is already running. Close its window and retry.' : 'Cannot start helper: ' + e.code)
  process.exitCode = 1
})
server.listen(47831, '127.0.0.1', async () => {
  if (process.argv[3] !== '--test') {
    console.log('Serena USB status v2 running for', origin)
    console.log('Checking reader now. Leave this window open.')
    pending = probe().finally(() => { pending = undefined })
    await pending.catch(() => {})
    return
  }
  try {
    const url = 'http://127.0.0.1:47831/status'
    for (const [method, source, expected] of [['GET', 'https://example.org', 403], ['POST', origin, 403],
      ['OPTIONS', origin, 204], ['GET', origin, 200]]) {
      const response = await fetch(url, { method, headers: { Origin: source } })
      console.log(method, response.status, await response.text())
      if (response.status !== expected) process.exitCode = 1
    }
  } finally { server.close() }
})
