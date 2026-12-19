import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'

const origin = process.argv[2] || 'http://localhost:3000'
const site = new URL(origin)
if (site.origin !== origin || !(site.protocol === 'https:' || origin === 'http://localhost:3000')) {
  throw Error('Use the exact HTTPS Serena origin without a trailing slash.')
}

async function probe() {
  const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = `$ErrorActionPreference='Stop'
    $devices = @(Get-CimInstance Win32_PnPEntity -Filter "Present=True" |
      Where-Object { $_.DeviceID -like 'USB\\VID_9915&PID_1116\\*' })
    if (!$devices.Count) { 'absent' }
    elseif ($devices.Count -ne 1 -or $devices[0].ConfigManagerErrorCode -ne 0) { 'check' }
    else { 'detected' }`
  const { stdout } = await promisify(execFile)(shell, ['-NoProfile', '-NonInteractive', '-Command', script],
    { windowsHide: true, timeout: 7000 })
  if (!['absent', 'check', 'detected'].includes(stdout.trim())) throw Error('USB status unavailable')
  return stdout.trim()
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
server.listen(47831, '127.0.0.1', async () => {
  if (process.argv[3] !== '--test') return console.log('Serena USB status running for', origin)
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
