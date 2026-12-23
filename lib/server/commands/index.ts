import 'server-only'
import { revalidateTag } from 'next/cache'
import { after } from 'next/server'
import { nowISO, businessDateAt } from '../../dates'
import type { Settings } from '../../types'
import { getDb, newId, withTx } from '../db'
import { nightAudit } from '../nightAudit'
import { emails, sendMail } from '../mailer'
import { publishChange } from '../realtime'
import { ensureSeeded } from '../seed'
import { adminCommands } from './admin'
import { businessCommands } from './business'
import { CommandError, allowed, def, fail, isoDate, type Actor, type CommandDef, type Ctx } from './context'
import { frontdeskCommands } from './frontdesk'
import { operationsCommands } from './operations'
import { portalCommands } from './portal'
import { reservationCommands } from './reservations'
import { z } from 'zod'

const systemCommands = {
  'system.testEmail': def({
    roles: ['manager'],
    schema: z.object({}),
    async run(ctx) {
      const mail = emails.hotelAlert(ctx.settings.hotel, 'Test email', [['Sent by', ctx.user.name], ['To', ctx.user.email]], 'If you can read this, the hotel email settings work.')
      const r = await sendMail({ to: ctx.user.email, ...mail })
      if (!r.ok) fail(`Email failed: ${r.error ?? 'unknown error'}. Check SMTP_USER and SMTP_PASS (a Gmail App Password).`)
      return { simulated: !!r.simulated, to: ctx.user.email }
    },
  }),
  'system.nightAudit': def({
    screens: ['dashboard', 'front-desk'],
    roles: ['manager', 'frontdesk'],
    schema: z.object({ businessDate: isoDate }),
    async run(ctx, { businessDate }) {
      return nightAudit(ctx, businessDate)
    },
  }),
}

export const COMMANDS: Record<string, CommandDef> = {
  ...reservationCommands,
  ...frontdeskCommands,
  ...operationsCommands,
  ...adminCommands,
  ...businessCommands,
  ...portalCommands,
  ...systemCommands,
}

/** `server: true` marks an infrastructure failure (not a business rule): safe to retry. */
export type CommandResult = ({ ok: true } & Record<string, unknown>) | { ok: false; error: string; server?: true }

/** Runs one command in a transaction, writes its audit entries, then notifies devices and sends emails. */
export async function runCommand(user: Actor, type: string, payload: unknown, opts: { system?: boolean; internal?: boolean; businessDate?: string } = {}): Promise<CommandResult> {
  const d = COMMANDS[type]
  if (!d || (d.internal && !opts.internal)) return { ok: false, error: 'Unknown action.' }
  const db = await getDb()
  await ensureSeeded(db)
  const parsed = d.schema.safeParse(payload ?? {})
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return { ok: false, error: `Check the form${issue?.path.length ? ` (${issue.path.join('.')})` : ''}: ${issue?.message ?? 'invalid input'}` }
  }
  let afterCommit: Ctx['afterCommit'] = []
  try {
    const { result, touched } = await withTx(async (tx) => {
      const settings = await tx.get<Settings>('settings', 'main')
      if (!settings) return fail('Hotel settings unavailable.')
      const now = nowISO()
      if (type === 'system.nightAudit') {
        if (opts.system) fail('Night audit requires a signed-in staff member.')
      } else if (!opts.system) {
        if (settings.businessDate < businessDateAt(new Date(now))) fail('Night audit required. Close the previous business day before starting work.')
        if (opts.businessDate && opts.businessDate !== settings.businessDate) fail('The business day changed. Refresh before saving.')
      }
      if (!opts.system && !allowed({ user, settings }, d)) fail('Not available for your role.')
      const ctx: Ctx = {
        tx,
        user,
        settings,
        today: settings.businessDate,
        now,
        audit: [],
        afterCommit: [],
        log(module, action, detail, ref, userId) {
          this.audit.push({ at: nowISO(), userId: userId ?? user.id, module, action, detail, ref })
        },
        after(fn) {
          this.afterCommit.push(fn)
        },
      }
      const out = await d.run(ctx, parsed.data)
      if (ctx.audit.length) {
        await tx.db.collection('audit').insertMany(
          ctx.audit.map((a) => ({ _id: newId('a_') as never, ...a })),
          tx.session ? { session: tx.session } : {},
        )
      }
      afterCommit = ctx.afterCommit
      return out ?? {}
    })
    const colls = [...touched]
    if (touched.has('settings') || touched.has('roomTypes')) {
      try {
        revalidateTag('site', 'max')
      } catch {}
    }
    const jobs = [publishChange(colls), ...afterCommit.map((fn) => fn().catch((e) => console.error('[after]', e)))]
    try {
      after(() => Promise.all(jobs))
    } catch {
      await Promise.all(jobs)
    }
    return { ok: true, ...(result as Record<string, unknown>) }
  } catch (e) {
    if (e instanceof CommandError) return { ok: false, error: e.message }
    console.error(`[command ${type}]`, e)
    return { ok: false, error: 'Something went wrong on the server. Please try again.', server: true }
  }
}

export const WEB_ACTOR: Actor = { id: 'web', name: 'Booking engine', email: '', title: 'Website', role: 'manager', initials: 'WB', active: true }
