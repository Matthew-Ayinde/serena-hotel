import type { Charge, Payment } from './types'

export interface TaxRates {
  serviceRate: number
  vatRate: number
  levyRate?: number
}

export const DEFAULT_TAXES: TaxRates = { serviceRate: 0.1, vatRate: 0.075, levyRate: 0 }

export interface TaxBreakdown {
  net: number
  service: number
  levy: number
  vat: number
  total: number
}

/** Service charge (and any levy) on the net amount, then VAT on net + service. */
export function withTaxes(net: number, rates: TaxRates = DEFAULT_TAXES): TaxBreakdown {
  const service = Math.round(net * rates.serviceRate)
  const levy = Math.round(net * (rates.levyRate ?? 0))
  const vat = Math.round((net + service) * rates.vatRate)
  return { net, service, levy, vat, total: net + service + levy + vat }
}

export function stayQuote(rate: number, nights: number, rates: TaxRates = DEFAULT_TAXES, extras = 0) {
  return { rate, nights, roomNet: rate * nights, extras, ...withTaxes(rate * nights + extras, rates) }
}

export function folioTotals(charges: Charge[], payments: Payment[], rates: TaxRates = DEFAULT_TAXES) {
  const active = charges.filter((c) => !c.void)
  const taxes = withTaxes(active.reduce((sum, c) => sum + c.amount, 0), rates)
  const paid = payments.reduce((sum, p) => sum + p.amount, 0)
  return { ...taxes, paid, balance: taxes.total - paid }
}

export type FolioTotals = ReturnType<typeof folioTotals>
