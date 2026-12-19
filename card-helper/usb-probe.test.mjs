import test from 'node:test'
import assert from 'node:assert/strict'
import { probe, parseDevices } from './usb-probe.mjs'

const device = 'USB\\VID_9915&PID_1116\\TEST'
const other = 'USB\\VID_1111&PID_1116\\TEST'
test('connected, disconnected, duplicate and multiple devices', () => {
  assert.equal(parseDevices(Buffer.from('ID: ' + device.toLowerCase(), 'utf16le')), 'detected')
  assert.equal(parseDevices(Buffer.from(other + '\nHID\\VID_9915&PID_1116\\TEST')), 'absent')
  assert.equal(parseDevices(Buffer.from(device + '\n' + device)), 'detected')
  assert.equal(parseDevices(Buffer.from(device + '\n' + device + '2')), 'check')
  assert.throws(() => parseDevices(Buffer.from('Unsupported option')))
})
test('PowerShell fallback and failure reporting', async () => {
  const log = []
  const runner = async file => {
    if (file.endsWith('pnputil.exe')) throw Object.assign(Error(), { killed: true })
    return { stdout: Buffer.from('detected\r\n') }
  }
  assert.equal(await probe(runner, msg => log.push(msg)), 'detected')
  assert.match(log[0], /timeout/)
  await assert.rejects(probe(async () => { throw Object.assign(Error(), {code:'EACCES'}) }, msg => log.push(msg)))
  assert.match(log.at(-1), /access denied/)
})

