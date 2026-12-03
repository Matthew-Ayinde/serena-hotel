'use client'

import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from './ui'

/** Inline script (in <head>) that applies the saved theme before first paint. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('sh-theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark')}catch(e){}})()`

export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(false)
  useEffect(() => setDark(document.documentElement.classList.contains('dark')), [])
  const toggle = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('sh-theme', next ? 'dark' : 'light')
    } catch {}
  }
  return (
    <button type="button" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'} className={cn('inline-flex size-9 items-center justify-center rounded-lg text-current/70 transition-colors hover:bg-current/10 hover:text-current', className)}>
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  )
}
