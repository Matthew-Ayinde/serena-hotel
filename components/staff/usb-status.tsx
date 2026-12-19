'use client'

import { useState } from 'react'
import { Button } from '@/components/ui'

export async function openCardLock() {
  try {
    const response = await fetch('http://127.0.0.1:47831/cardlock', {
      method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(10000),
    })
    return response.status === 204
  } catch {
    return false
  }
}

export function UsbStatus({ allowLaunch = false }: { allowLaunch?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Issue cards separately in CardLock.')
  async function launch() {
    setBusy(true)
    setMessage('Opening CardLock…')
    setMessage(await openCardLock() ? 'Continue in CardLock and record each issued card here.'
      : 'Open CardLock manually. Check the helper, CardLock shortcut and browser local access.')
    setBusy(false)
  }
  async function check() {
    setBusy(true)
    setMessage('Checking this computer...')
    try {
      const response = await fetch('http://127.0.0.1:47831/status', {
        cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) return setMessage('USB check failed. Check the Windows helper and driver.')
      const { usb } = await response.json()
      setMessage(usb === 'detected' ? 'Matching USB device detected. Verify issuance in CardLock.'
        : usb === 'absent' ? 'No matching reader found. Check the USB connection.'
        : 'Check the reader in Windows Device Manager.')
    } catch {
      setMessage('Cannot reach the local helper. Check that it is running and local access is allowed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="no-print my-2 flex flex-wrap items-center gap-2">
      {allowLaunch && <Button type="button" size="sm" disabled={busy} onClick={launch}>Open CardLock</Button>}
      <Button type="button" size="sm" loading={busy} disabled={busy} onClick={check}>Check reader</Button>
      <span role="status" className="flex-1 text-xs text-ink-2">{message}</span>
    </div>
  )
}
