'use client'

import { Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

type InstallPrompt = Event & { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }

export function InstallApp({ showStatus = false }: { showStatus?: boolean }) {
  const [visible, setVisible] = useState(false)
  const [online, setOnline] = useState<boolean>()
  const dialog = useRef<HTMLDialogElement>(null)
  const pending = useRef<InstallPrompt | null>(null)

  useEffect(() => {
    const mode = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)')
    const sync = () => {
      setOnline(navigator.onLine)
      setVisible(!mode.matches && !(navigator as Navigator & { standalone?: boolean }).standalone)
    }
    const capture = (event: Event) => {
      event.preventDefault()
      pending.current = event as InstallPrompt
    }
    const installed = () => {
      pending.current = null
      dialog.current?.close()
      setVisible(false)
    }
    sync()
    mode.addEventListener('change', sync)
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', installed)
    const network = () => setOnline(navigator.onLine)
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    return () => {
      mode.removeEventListener('change', sync)
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', installed)
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
    }
  }, [])

  async function install() {
    const request = pending.current
    pending.current = null
    if (request) {
      try {
        if ((await request.prompt()).outcome === 'accepted') setVisible(false)
        return
      } catch { /* The browser may have expired the prompt. */ }
    }
    dialog.current?.showModal()
  }

  return <>
    {showStatus && <span role="status" className="text-xs">{online === false ? 'Offline · Reconnect to sign in' : online ? 'Online' : ''}</span>}
    {visible && <>
      <button type="button" onClick={install} className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-medium ring-1 ring-current/25 hover:bg-gold/10">
        <Download className="size-4" /> Install App
      </button>
      <dialog ref={dialog} aria-labelledby="install-title" className="m-auto w-[min(90vw,25rem)] rounded-2xl bg-canvas p-6 text-sm text-ink shadow-xl backdrop:bg-black/60">
        <h2 id="install-title" className="font-display text-2xl">Install Serena Hotel</h2>
        <p className="mt-2 text-ink-2">Open staff sign-in from your home screen or desktop.</p>
        <ul className="my-5 space-y-3">
          <li><strong>iPhone or iPad</strong> — In Safari, tap Share, then Add to Home Screen. Enable Open as Web App if shown and tap Add.</li>
          <li><strong>Android</strong> — Open the Chrome menu and choose Add to Home screen, then Install.</li>
          <li><strong>Windows or Mac</strong> — Select the install icon in the Chrome or Edge address bar. In Safari on Mac, choose File → Add to Dock.</li>
        </ul>
        <p className="text-xs text-ink-2">If installation is unavailable, check for an existing app or open the secure hotel website in a supported browser.</p>
        <button type="button" className="mt-5 w-full rounded-xl bg-gold py-3 font-semibold text-on-gold" onClick={() => dialog.current?.close()}>Close</button>
      </dialog>
    </>}
  </>
}
