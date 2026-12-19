import { createInterface } from 'node:readline/promises'
const rl = createInterface({ input: process.stdin, output: process.stdout })
try {
  const site = new URL((await rl.question('Paste your trusted Serena trial URL and press Enter: ')).trim())
  if (site.protocol !== 'https:' || site.username || site.password) throw Error('Use a trusted HTTPS site.')
  const ok = await rl.question('Allow reader status and opening CardLock for ' + site.origin + ' only? Type YES to start: ')
  if (ok.trim() === 'YES') {
    process.argv[2] = site.origin
    process.argv.length = 3
    await import('./usb-status.mjs')
  }
} finally { rl.close() }
