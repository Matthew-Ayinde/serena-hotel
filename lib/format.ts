export type Tone = 'neutral' | 'gold' | 'ok' | 'warn' | 'danger' | 'info' | 'dark'

const nairaFmt = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 })
const intFmt = new Intl.NumberFormat('en-NG')

export function naira(amount: number) {
  const sign = amount < 0 ? '−' : ''
  return `${sign}₦${nairaFmt.format(Math.abs(Math.round(amount)))}`
}

export function nairaCompact(amount: number) {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '−' : ''
  if (abs >= 1_000_000) return `${sign}₦${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, '')}M`
  if (abs >= 1_000) return `${sign}₦${Math.round(abs / 1_000)}K`
  return naira(amount)
}

export const int = (n: number) => intFmt.format(n)

export const pct = (value: number, digits = 0) => `${(value * 100).toFixed(digits)}%`

export const plural = (n: number, word: string, pluralWord = `${word}s`) => `${n} ${n === 1 ? word : pluralWord}`

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')

export const fullName = (g: { firstName: string; lastName: string } | undefined) => (g ? `${g.firstName} ${g.lastName}` : 'Unknown guest')

export const maskId = (value?: string) => (value ? `···${value.slice(-4)}` : '')
