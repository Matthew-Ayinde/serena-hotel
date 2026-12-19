import 'server-only'
import { fmtDate, nightsBetween } from '../dates'
import { naira } from '../format'
import { folioTotals } from '../pricing'
import type { Charge, Guest, Payment, Reservation, Settings } from '../types'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Email-safe invoice table (inline styles only). */
export function invoiceHtml(settings: Settings, res: Reservation, guest: Guest, roomNo: string, charges: Charge[], payments: Payment[]) {
  const t = folioTotals(charges, payments, settings)
  const lines = charges
    .filter((c) => !c.void)
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((c) => `<tr><td style="padding:7px 0;border-bottom:1px solid #f0ece3;color:#8a8272;white-space:nowrap">${fmtDate(c.date)}</td><td style="padding:7px 8px;border-bottom:1px solid #f0ece3">${esc(c.desc)}</td><td style="padding:7px 0;border-bottom:1px solid #f0ece3;text-align:right;white-space:nowrap">${naira(c.amount)}</td></tr>`)
    .join('')
  const row = (k: string, v: string, bold = false) => `<tr><td style="padding:5px 0;color:${bold ? '#17140e' : '#8a8272'};${bold ? 'font-weight:bold' : ''}">${esc(k)}</td><td style="padding:5px 0;text-align:right;${bold ? 'font-weight:bold' : ''}">${v}</td></tr>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;margin:6px 0 4px">
  <tr><td style="color:#8a8272;padding-bottom:10px">Billed to<br><span style="color:#17140e">${esc(`${guest.firstName} ${guest.lastName}`)}${Array.from(new Set(payments.map((p) => p.company))).map((name) => name ? `<br>${esc(name)}` : '').join('')}</span></td>
  <td style="text-align:right;color:#8a8272;padding-bottom:10px">Stay<br><span style="color:#17140e">Room ${esc(roomNo)} · ${fmtDate(res.checkIn, 'd MMM')} – ${fmtDate(res.checkOut, 'd MMM yyyy')} · ${nightsBetween(res.checkIn, res.checkOut)} nights</span></td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px">${lines}</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;margin-top:10px">
${row('Subtotal', naira(t.net))}${row(`Service charge ${Math.round(settings.serviceRate * 100)}%`, naira(t.service))}${t.levy ? row('Levy', naira(t.levy)) : ''}${row(`VAT ${(settings.vatRate * 100).toFixed(1).replace(/\.0$/, '')}%`, naira(t.vat))}${row('Total', naira(t.total), true)}
${payments.map((p) => row(p.amount < 0 ? `Refund · ${p.method}` : `Paid · ${p.method}`, naira(-p.amount))).join('')}${row('Balance', naira(Math.max(0, t.balance)), true)}</table>
<p style="font-size:12px;color:#8a8272;margin-top:14px">TIN ${esc(settings.hotel.tin)} · ${esc(settings.hotel.rcNumber)} · Bank transfer: ${esc(settings.hotel.bank.name)} ${esc(settings.hotel.bank.account)} (${esc(settings.hotel.bank.accountName)})</p>`
}
