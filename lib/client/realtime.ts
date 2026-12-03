'use client'

import { useHotel } from './store'

/**
 * Keeps this device in step with every other one. Ably pushes a "changed" signal the
 * moment anything is saved; without Ably (or while it reconnects) the device polls.
 */
export function startLiveSync() {
  let stopped = false
  let timer: ReturnType<typeof setInterval> | undefined
  let interval = 0
  let close: (() => void) | undefined
  const tick = () => {
    if (document.visibilityState === 'visible') useHotel.getState().sync()
  }
  const poll = (ms: number) => {
    if (ms === interval) return
    interval = ms
    if (timer) clearInterval(timer)
    timer = setInterval(tick, ms)
  }
  poll(5000)

  if (useHotel.getState().realtime) {
    import('ably')
      .then((Ably) => {
        if (stopped) return
        const client = new Ably.Realtime({ authUrl: '/api/realtime/token', autoConnect: true, disconnectedRetryTimeout: 5000 })
        const channel = client.channels.get('hotel')
        let pending: ReturnType<typeof setTimeout> | undefined
        channel.subscribe('changed', () => {
          // Coalesce bursts (a check-out writes several collections at once).
          if (pending) return
          pending = setTimeout(() => {
            pending = undefined
            useHotel.getState().sync()
          }, 150)
        })
        client.connection.on('connected', () => {
          poll(60_000)
          useHotel.getState().sync()
        })
        client.connection.on(['disconnected', 'suspended', 'failed'], () => poll(5000))
        close = () => client.close()
      })
      .catch(() => poll(5000))
  }

  const onVisible = () => document.visibilityState === 'visible' && useHotel.getState().sync()
  const onOnline = () => useHotel.getState().setOnline(true)
  const onOffline = () => useHotel.getState().setOnline(false)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)

  return () => {
    stopped = true
    if (timer) clearInterval(timer)
    close?.()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
  }
}
