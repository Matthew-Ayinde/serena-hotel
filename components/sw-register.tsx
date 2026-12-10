'use client'

import { useEffect } from 'react'

export function ServiceWorkerRegister() {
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
    const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
  }, [])
  return null
}
