import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'

const run = promisify(execFile)
const options = { windowsHide: true, maxBuffer: 4 * 1024 * 1024, encoding: 'buffer' }

function decode(data) {
  return data.toString(data.includes(0) ? 'utf16le' : 'utf8').replace(/^\uFEFF/, '').trim()
}

export function parseDevices(data) {
  // Only match the physical USB instance, never a HID child or a disconnected registry entry.
  const ids = decode(data).match(/\bUSB\\VID_[0-9a-f]{4}&PID_[0-9a-f]{4}[^\\\s]*\\[^\s]+/gi)
  if (!ids) throw Error('No readable USB list')
  const matches = new Set(ids.map(id => id.toUpperCase()).filter(id => id.startsWith('USB\\VID_9915&PID_1116\\')))
  return matches.size === 1 ? 'detected' : matches.size ? 'check' : 'absent'
}

function reason(error) {
  if (error.killed || error.code === 'ETIMEDOUT') return 'timeout'
  if (error.code === 'ENOENT') return 'utility missing'
  if (['EPERM', 'EACCES'].includes(error.code) || /access.*denied|unauthorized/i.test(String(error.stderr))) return 'access denied'
  return error.code != null ? 'exit ' + error.code : 'unreadable output'
}

export async function probe(execute = run, log = console.log) {
  const system = join(process.env.SystemRoot || 'C:\\Windows', 'System32')
  const start = Date.now()
  const report = (source, state) => {
    log('[USB] ' + source + ' / ' + state + ' / ' + (Date.now() - start) + ' ms')
    return state
  }
  try {
    const { stdout } = await execute(join(system, 'pnputil.exe'), ['/enum-devices', '/connected'],
      { ...options, timeout: 3500 })
    return report('PnPUtil', parseDevices(stdout))
  } catch (error) {
    log('[USB] PnPUtil / ' + reason(error) + ' / trying PowerShell')
  }

  const script = String.raw`$ErrorActionPreference='Stop'
    $devices = @(Get-CimInstance -ClassName Win32_PnPEntity -Filter "Present=True AND DeviceID LIKE 'USB%9915%1116%'" -Property DeviceID,ConfigManagerErrorCode |
      Where-Object { $_.DeviceID -like 'USB\VID_9915&PID_1116\*' })
    if (!$devices.Count) { 'absent' }
    elseif ($devices.Count -ne 1 -or $devices[0].ConfigManagerErrorCode -ne 0) { 'check' }
    else { 'detected' }`
  try {
    const { stdout } = await execute(join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', script], { ...options, timeout: 5000 })
    const usb = decode(stdout)
    if (!['absent', 'check', 'detected'].includes(usb)) throw Error('Invalid response')
    return report('PowerShell', usb)
  } catch (error) {
    log('[USB] PowerShell / ' + reason(error) + ' / unable to check')
    throw error
  }
}

