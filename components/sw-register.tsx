'use client'

import { useEffect, useState } from 'react'

export function ServiceWorkerRegister() {
  const [update, setUpdate] = useState<ServiceWorker>()
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    if (process.env.NODE_ENV !== 'production') {
      // A worker left over from a production run on this origin would serve stale dev CSS/JS
      // (dev asset URLs don't change when their content does). Remove it and its caches.
      void navigator.serviceWorker.getRegistrations().then(async (regs) => {
        if (!regs.length) return
        await Promise.all(regs.map((r) => r.unregister()))
        const keys = 'caches' in window ? await caches.keys() : []
        await Promise.all(keys.filter((k) => k.startsWith('serena-')).map((k) => caches.delete(k)))
        window.location.reload()
      })
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    const register = async () => {
      const registration = await navigator.serviceWorker.register('/sw.js?v=' + process.env.NEXT_PUBLIC_APP_BUILD)
      if (signal.aborted) return
      function check() {
        const worker = registration.installing
        if (worker) worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && registration.active) setUpdate(worker)
        }, { signal })
        if (registration.waiting && registration.active) setUpdate(registration.waiting)
      }
      registration.addEventListener('updatefound', check, { signal })
      navigator.serviceWorker.addEventListener('controllerchange', () => setUpdate(undefined), { signal })
      check()
    }
    let checking = false
    const refresh = async () => {
      if (document.hidden || checking || !navigator.onLine) return
      checking = true
      try {
        const response = await fetch('/app-version', { cache: 'no-store', signal })
        const version = response.ok && await response.json()
        if (typeof version === 'string' && version !== process.env.NEXT_PUBLIC_APP_BUILD && /^[a-z0-9]+$/i.test(version)) {
          await navigator.serviceWorker.register('/sw.js?v=' + version)
        }
      } catch { /* Retry on the next check. */ }
      finally { checking = false }
    }
    const timer = setInterval(refresh, 15 * 60_000)
    document.addEventListener('visibilitychange', refresh, { signal })
    void register().catch(() => undefined)
    return () => { clearInterval(timer); controller.abort() }
  }, [])

  if (!update) return null
  return (
    <aside role="status" className="fixed inset-x-4 bottom-6 z-[100] mx-auto flex max-w-md items-center gap-3 rounded-xl bg-noir p-4 text-sm text-cream shadow-xl">
      <span>Update available. Save your work before reloading.</span>
      <button className="font-semibold text-gold" onClick={() => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
        update.postMessage('ACTIVATE')
      }}>Reload</button>
      <button onClick={() => setUpdate(undefined)}>Later</button>
    </aside>
  )
}
