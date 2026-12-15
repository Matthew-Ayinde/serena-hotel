import 'server-only'
import nodemailer, { type Transporter } from 'nodemailer'
import { fmtDate } from '../dates'
import { naira } from '../format'
import { fmtDeadline } from '../holds'
import { cancellationSummary, clock } from '../policies'
import type { HotelProfile } from '../types'
import { EMAIL_LOGO_CID, EMAIL_LOGO_PNG } from './email-logo'
import { env } from './env'

let transport: Transporter | null | undefined

function getTransport() {
  if (transport !== undefined) return transport
  transport = env.smtp.configured
    ? nodemailer.createTransport({
        host: env.smtp.host,
        port: env.smtp.port,
        secure: env.smtp.port === 465,
        auth: { user: env.smtp.user, pass: env.smtp.pass },
        pool: false,
      })
    : null
  return transport
}

export interface Mail {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}

/** Sends through Gmail SMTP. Without SMTP settings, the email is printed to the server log instead. */
export async function sendMail(mail: Mail): Promise<{ ok: boolean; simulated?: boolean; error?: string }> {
  if (!mail.to || mail.to === '—' || !/@/.test(mail.to)) return { ok: false, error: 'No email address' }
  const t = getTransport()
  if (!t) {
    console.info(`\n[mail:simulated] To: ${mail.to}\nSubject: ${mail.subject}\n${mail.text}\n`)
    return { ok: true, simulated: true }
  }
  try {
    // The header logo travels with the email as an inline (cid:) attachment.
    const attachments = mail.html.includes(`cid:${EMAIL_LOGO_CID}`)
      ? [{ filename: 'serena-logo.png', content: Buffer.from(EMAIL_LOGO_PNG, 'base64'), contentType: 'image/png', cid: EMAIL_LOGO_CID }]
      : undefined
    await t.sendMail({ from: env.smtp.from, to: mail.to, subject: mail.subject, html: mail.html, text: mail.text, replyTo: mail.replyTo, attachments })
    return { ok: true }
  } catch (e) {
    console.error('[mail] send failed', e)
    return { ok: false, error: (e as Error).message }
  }
}

/* ── Templates ────────────────────────────────────────────────────────────── */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function layout(hotel: HotelProfile, title: string, body: string, preheader = '') {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:#f4f1ea;font-family:Helvetica,Arial,sans-serif;color:#17140e">
<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #ece7dc">
<tr><td style="background:#14120e;padding:28px 32px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="width:52px;vertical-align:middle"><img src="cid:${EMAIL_LOGO_CID}" width="52" height="52" alt="${esc(hotel.name)}" style="display:block;width:52px;height:52px;border:0;border-radius:10px"></td>
    <td style="padding-left:16px;vertical-align:middle;font-family:Georgia,serif;color:#f6efe0;font-size:20px;letter-spacing:.02em">${esc(hotel.name)}</td>
  </tr></table>
</td></tr>
<tr><td style="padding:32px">
  <h1 style="font-family:Georgia,serif;font-weight:normal;font-size:26px;margin:0 0 6px">${esc(title)}</h1>
  <div style="width:44px;height:2px;background:#efba0a;margin:0 0 22px"></div>
  ${body}
</td></tr>
<tr><td style="padding:22px 32px;background:#faf8f3;border-top:1px solid #ece7dc;font-size:12px;line-height:1.6;color:#8a8272">
  ${esc(hotel.name)} · ${esc(hotel.address)}<br>${esc(hotel.phone)} · <a href="mailto:${esc(hotel.email)}" style="color:#7a5c00">${esc(hotel.email)}</a>
</td></tr></table></td></tr></table></body></html>`
}

const p = (t: string) => `<p style="font-size:15px;line-height:1.65;margin:0 0 14px;color:#3d382f">${t}</p>`
const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${esc(href)}" style="display:inline-block;background:#efba0a;color:#17140e;text-decoration:none;font-weight:bold;font-size:14px;padding:13px 26px;border-radius:8px">${esc(label)}</a></p>`
const code = (c: string) =>
  `<p style="margin:22px 0;font-family:'Courier New',monospace;font-size:34px;letter-spacing:10px;font-weight:bold;color:#17140e;background:#fdf5da;border:1px solid #f0dc98;border-radius:10px;padding:16px;text-align:center">${esc(c)}</p>`
const rows = (items: [string, string][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;font-size:14px">${items
    .map(([k, v]) => `<tr><td style="padding:9px 0;border-bottom:1px solid #f0ece3;color:#8a8272">${esc(k)}</td><td style="padding:9px 0;border-bottom:1px solid #f0ece3;text-align:right;color:#17140e">${esc(v)}</td></tr>`)
    .join('')}</table>`

const deadline = (by: string) =>
  `<p style="margin:20px 0;padding:14px 16px;border-radius:10px;background:#fdf5da;border:1px solid #f0dc98;font-size:15px;color:#17140e;text-align:center">Pay by <strong>${esc(by)}</strong></p>`

const plain = (lines: string[]) => lines.filter(Boolean).join('\n')

export const emails = {
  loginCode(hotel: HotelProfile, name: string, c: string): Omit<Mail, 'to'> {
    return {
      subject: `${c} is your ${hotel.shortName} sign-in code`,
      html: layout(hotel, 'Your sign-in code', p(`Hello ${esc(name.split(' ')[0]!)},`) + p('Use this code to finish signing in to the staff system. It expires in 10 minutes.') + code(c) + p('If you did not try to sign in, tell the general manager straight away.'), `Your code is ${c}`),
      text: plain([`Your ${hotel.shortName} sign-in code is ${c}.`, 'It expires in 10 minutes.']),
    }
  },
  passwordReset(hotel: HotelProfile, name: string, link: string): Omit<Mail, 'to'> {
    return {
      subject: `Reset your ${hotel.shortName} staff password`,
      html: layout(hotel, 'Reset your password', p(`Hello ${esc(name.split(' ')[0]!)},`) + p('Someone asked to reset the password for your staff account. The link works for 30 minutes.') + button(link, 'Choose a new password') + p('If this was not you, ignore this email. Your password stays the same.')),
      text: plain(['Reset your password:', link, 'The link works for 30 minutes.']),
    }
  },
  staffWelcome(hotel: HotelProfile, name: string, email: string, password: string, link: string): Omit<Mail, 'to'> {
    return {
      subject: `Your ${hotel.name} staff account`,
      html: layout(
        hotel,
        'Welcome to the team',
        p(`Hello ${esc(name.split(' ')[0]!)},`) + p('An account has been created for you on the hotel management system.') + rows([['Email', email], ['Temporary password', password]]) + button(link, 'Sign in') + p('You will be asked to choose your own password the first time you sign in.'),
      ),
      text: plain([`Sign in at ${link}`, `Email: ${email}`, `Temporary password: ${password}`]),
    }
  },
  portalCode(hotel: HotelProfile, name: string, c: string): Omit<Mail, 'to'> {
    return {
      subject: `${c} is your code to manage your booking`,
      html: layout(hotel, 'Manage your booking', p(`Hello ${esc(name)},`) + p('Use this code to open your booking. It expires in 10 minutes.') + code(c), `Your code is ${c}`),
      text: plain([`Your code to manage your ${hotel.name} booking is ${c}.`]),
    }
  },
  bookingConfirmation(
    hotel: HotelProfile,
    d: { first: string; code: string; typeName: string; checkIn: string; checkOut: string; nights: number; adults: number; plan: string; total: number; paid: number; portalUrl: string; extras?: string[] },
  ): Omit<Mail, 'to'> {
    const due = Math.max(0, d.total - d.paid)
    return {
      subject: `Booking confirmed · ${d.code} · ${hotel.name}`,
      html: layout(
        hotel,
        `You're booked, ${esc(d.first)}`,
        p(`Thank you for choosing ${esc(hotel.name)}. Your reservation is confirmed and we look forward to welcoming you.`) +
          rows([
            ['Booking reference', d.code],
            ['Room', d.typeName],
            ['Rate', d.plan],
            ['Check-in', `${fmtDate(d.checkIn, 'EEEE d MMMM yyyy')} · from ${clock(hotel.checkInTime)}`],
            ['Check-out', `${fmtDate(d.checkOut, 'EEEE d MMMM yyyy')} · by ${clock(hotel.checkOutTime)}`],
            ['Guests', `${d.adults} adult${d.adults === 1 ? '' : 's'} · ${d.nights} night${d.nights === 1 ? '' : 's'}`],
            ...(d.extras?.length ? ([['Extras', d.extras.join(', ')]] as [string, string][]) : []),
            ['Total incl. service charge and VAT', naira(d.total)],
            ['Paid', naira(d.paid)],
            ['Due at the hotel', naira(due)],
          ]) +
          button(d.portalUrl, 'Manage your booking') +
          p(`${esc(cancellationSummary(hotel.checkInTime))} Please bring a valid government-issued ID for check-in. <a href="${esc(env.siteUrl)}/policies" style="color:#7a5c00">Hotel policies</a>.`) +
          p(`Need anything before you arrive? Reply to this email or message us on WhatsApp at ${esc(hotel.whatsapp)}.`),
        `Booking ${d.code} confirmed`,
      ),
      text: plain([`Booking ${d.code} confirmed.`, `${d.typeName}, ${d.checkIn} to ${d.checkOut}.`, `Total ${naira(d.total)}, paid ${naira(d.paid)}, due ${naira(due)}.`, `Manage: ${d.portalUrl}`]),
    }
  },
  reservationHeld(
    hotel: HotelProfile,
    d: { first: string; code: string; typeName: string; checkIn: string; checkOut: string; nights: number; adults: number; plan: string; total: number; until: string; payUrl: string; portalUrl: string; extras?: string[] },
  ): Omit<Mail, 'to'> {
    const by = fmtDeadline(d.until)
    return {
      subject: `Room reserved · pay by ${by} · ${d.code}`,
      html: layout(
        hotel,
        `Your room is reserved, ${esc(d.first)}`,
        p(`We are holding your room at ${esc(hotel.name)}. <strong>Nothing has been charged yet.</strong> Your reservation is guaranteed only once it is paid in full, so please complete your payment before the deadline below.`) +
          deadline(by) +
          rows([
            ['Booking reference', d.code],
            ['Room', d.typeName],
            ['Rate', d.plan],
            ['Check-in', `${fmtDate(d.checkIn, 'EEEE d MMMM yyyy')} · from ${clock(hotel.checkInTime)}`],
            ['Check-out', `${fmtDate(d.checkOut, 'EEEE d MMMM yyyy')} · by ${clock(hotel.checkOutTime)}`],
            ['Guests', `${d.adults} adult${d.adults === 1 ? '' : 's'} · ${d.nights} night${d.nights === 1 ? '' : 's'}`],
            ...(d.extras?.length ? ([['Extras', d.extras.join(', ')]] as [string, string][]) : []),
            ['Total to pay (incl. service charge and VAT)', naira(d.total)],
          ]) +
          button(d.payUrl, `Pay ${naira(d.total)}`) +
          p(`You can also pay from <a href="${esc(d.portalUrl)}" style="color:#7a5c00">Manage booking</a>. Once paid, payments are non-refundable; see our <a href="${esc(env.siteUrl)}/policies" style="color:#7a5c00">hotel policies</a>.`) +
          p(`<strong>If we have not received payment by ${esc(by)}, the reservation is cancelled automatically</strong> at no cost to you and the room is released to other guests.`),
        `Pay by ${by} to keep your room`,
      ),
      text: plain([`Room reserved: ${d.code}. Nothing charged yet.`, `Pay by ${by} to keep it: ${d.payUrl}`, `Total to pay: ${naira(d.total)}.`, 'If unpaid by the deadline, the reservation is cancelled automatically at no cost.']),
    }
  },
  holdReminder(hotel: HotelProfile, d: { first: string; code: string; typeName: string; checkIn: string; until: string; total: number; payUrl: string }): Omit<Mail, 'to'> {
    const by = fmtDeadline(d.until)
    return {
      subject: `Reminder: pay by ${by} to keep your room · ${d.code}`,
      html: layout(
        hotel,
        'Your reservation expires soon',
        p(`Hello ${esc(d.first)}, we are still holding your ${esc(d.typeName)} from ${fmtDate(d.checkIn, 'EEEE d MMMM')}, but we have not received payment yet.`) +
          deadline(by) +
          rows([['Booking reference', d.code], ['Total to pay', naira(d.total)]]) +
          button(d.payUrl, `Pay ${naira(d.total)}`) +
          p('After the deadline the room is released automatically. If your plans have changed, you do not need to do anything.'),
        `Pay by ${by} to keep your room`,
      ),
      text: plain([`Reservation ${d.code} expires ${by}.`, `Pay here: ${d.payUrl}`]),
    }
  },
  holdExpired(hotel: HotelProfile, d: { first: string; code: string; typeName: string; checkIn: string; checkOut: string; bookUrl: string }): Omit<Mail, 'to'> {
    return {
      subject: `Reservation ${d.code} has expired`,
      html: layout(
        hotel,
        'Your reservation has expired',
        p(`Hello ${esc(d.first)},`) +
          p(`We did not receive payment for reservation <strong>${esc(d.code)}</strong> (${esc(d.typeName)}, ${fmtDate(d.checkIn, 'd MMM')} – ${fmtDate(d.checkOut, 'd MMM yyyy')}) before the deadline, so it has been cancelled and the room released. You have not been charged.`) +
          p('If you would still like to stay with us, rooms may still be available.') +
          button(d.bookUrl, 'Book again'),
      ),
      text: plain([`Reservation ${d.code} expired without payment and has been cancelled. You were not charged.`, `Book again: ${d.bookUrl}`]),
    }
  },
  cancellation(hotel: HotelProfile, d: { first: string; code: string; retained: number; noShow?: boolean }): Omit<Mail, 'to'> {
    const note =
      d.retained > 0
        ? `In line with our policy, payments are non-refundable${d.noShow ? ' and a cancellation after check-in time is treated as a no-show' : ''}, so the ${naira(d.retained)} paid is not refunded.`
        : 'Nothing was paid on this booking, so there is nothing to refund.'
    return {
      subject: `Booking ${d.code} cancelled`,
      html: layout(hotel, 'Your booking is cancelled', p(`Hello ${esc(d.first)},`) + p(`Booking <strong>${esc(d.code)}</strong> has been cancelled.`) + p(note) + p('We hope to welcome you another time.')),
      text: plain([`Booking ${d.code} cancelled.`, note]),
    }
  },
  paymentReceipt(hotel: HotelProfile, d: { first: string; code: string; amount: number; method: string; ref?: string; balance: number }): Omit<Mail, 'to'> {
    return {
      subject: `Payment received · ${naira(d.amount)} · ${d.code}`,
      html: layout(hotel, 'Payment received', p(`Hello ${esc(d.first)}, thank you. We have received your payment.`) + rows([['Booking', d.code], ['Amount', naira(d.amount)], ['Method', d.method], ...(d.ref ? ([['Reference', d.ref]] as [string, string][]) : []), ['Balance remaining', naira(Math.max(0, d.balance))]])),
      text: plain([`Payment of ${naira(d.amount)} received for ${d.code} by ${d.method}.`]),
    }
  },
  paymentLink(hotel: HotelProfile, d: { first: string; code: string; amount: number; link: string }): Omit<Mail, 'to'> {
    return {
      subject: `Payment request · ${d.code}`,
      html: layout(hotel, 'Secure payment link', p(`Hello ${esc(d.first)},`) + p(`Please use the link below to pay ${naira(d.amount)} towards booking <strong>${esc(d.code)}</strong>. Payments are processed securely by Paystack.`) + button(d.link, `Pay ${naira(d.amount)}`)),
      text: plain([`Pay ${naira(d.amount)} for ${d.code}:`, d.link]),
    }
  },
  invoice(hotel: HotelProfile, d: { first: string; invoiceNo: string; html: string; total: number }): Omit<Mail, 'to'> {
    return {
      subject: `Invoice ${d.invoiceNo} · ${hotel.name}`,
      html: layout(hotel, `Invoice ${d.invoiceNo}`, p(`Hello ${esc(d.first)}, thank you for staying with us. Your final invoice is below.`) + d.html + p('We hope to welcome you back soon.')),
      text: plain([`Invoice ${d.invoiceNo}, total ${naira(d.total)}.`]),
    }
  },
  preArrival(hotel: HotelProfile, d: { first: string; code: string; checkIn: string; portalUrl: string }): Omit<Mail, 'to'> {
    return {
      subject: `See you soon · ${d.code}`,
      html: layout(hotel, `See you soon, ${esc(d.first)}`, p(`Your stay begins on ${fmtDate(d.checkIn, 'EEEE d MMMM')}. Save time at the desk by checking in online: add your arrival time and ID details, and tell us about any requests.`) + button(d.portalUrl, 'Check in online') + p(`Airport pickup can be arranged from the same page.`)),
      text: plain([`Check in online: ${d.portalUrl}`]),
    }
  },
  survey(hotel: HotelProfile, d: { first: string; link: string }): Omit<Mail, 'to'> {
    return {
      subject: `How was your stay, ${d.first}?`,
      html: layout(hotel, 'How was your stay?', p(`Thank you for staying with us, ${esc(d.first)}. Would you take one minute to tell us how we did? Every answer is read by the general manager.`) + button(d.link, 'Rate your stay')),
      text: plain(['Rate your stay:', d.link]),
    }
  },
  contactToHotel(hotel: HotelProfile, d: { name: string; email: string; phone?: string; subject: string; message: string }): Omit<Mail, 'to'> {
    return {
      subject: `Website enquiry: ${d.subject}`,
      html: layout(hotel, 'New website enquiry', rows([['Name', d.name], ['Email', d.email], ['Phone', d.phone || '—'], ['Subject', d.subject]]) + `<div style="white-space:pre-wrap;font-size:15px;line-height:1.6;background:#faf8f3;border-radius:8px;padding:16px">${esc(d.message)}</div>`),
      text: plain([`From ${d.name} <${d.email}> ${d.phone ?? ''}`, d.subject, d.message]),
      replyTo: d.email,
    }
  },
  contactAutoReply(hotel: HotelProfile, name: string): Omit<Mail, 'to'> {
    return {
      subject: `We received your message · ${hotel.name}`,
      html: layout(hotel, 'Thank you for writing to us', p(`Hello ${esc(name)},`) + p('Your message has reached our reservations team. We reply to every enquiry within a few hours, and usually much sooner.') + p(`For anything urgent, call us on ${esc(hotel.phone)}.`)),
      text: plain(['Thank you, we received your message and will reply shortly.']),
    }
  },
  hotelAlert(hotel: HotelProfile, title: string, lines: [string, string][], note = ''): Omit<Mail, 'to'> {
    return {
      subject: `${title} · ${hotel.shortName}`,
      html: layout(hotel, title, rows(lines) + (note ? p(esc(note)) : '')),
      text: plain([title, ...lines.map(([k, v]) => `${k}: ${v}`), note]),
    }
  },
}
