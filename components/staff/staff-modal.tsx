'use client'

import { useState } from 'react'
import { Modal } from '@/components/modal'
import { Button, Callout, Checkbox, Field, Input, Select } from '@/components/ui'
import { ROLE_LABEL } from '@/lib/permissions'
import type { Role, StaffUser } from '@/lib/types'
import { ROLES } from '@/lib/types'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

/** Add or edit a staff account (manager only). New staff get a temporary password by email. */
export function StaffModal({ staff, onClose, onSaved }: { staff: Partial<StaffUser>; onClose: () => void; onSaved?: () => void }) {
  const run = useHotel((s) => s.run)
  const [f, setF] = useState<Partial<StaffUser>>(staff)
  const [temp, setTemp] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const r = await run<{ tempPassword?: string }>('staff.save', {
      id: f.id,
      name: f.name,
      email: f.email,
      title: f.title,
      role: f.role,
      phone: f.phone || undefined,
      department: f.department || undefined,
      startDate: f.startDate || undefined,
      salary: f.salary ? Number(f.salary) : undefined,
      bankAccount: f.bankAccount || undefined,
      emergencyContact: f.emergencyContact || undefined,
      active: f.active !== false,
    })
    setBusy(false)
    if (!r.ok) return toast.error('Not saved', r.error)
    onSaved?.()
    if (r.tempPassword) {
      setTemp(r.tempPassword)
      toast.success('Account created', `Sign-in details emailed to ${f.email}.`)
    } else {
      toast.success('Staff record saved')
      onClose()
    }
  }
  if (temp)
    return (
      <Modal open onClose={onClose} size="sm" title="Account created" footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
        <Callout tone="gold" title="Temporary password">
          <span className="num text-base tracking-wider">{temp}</span>
          <div className="mt-1 text-xs">Also emailed to {f.email}. They must choose their own password at first sign-in.</div>
        </Callout>
      </Modal>
    )
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={staff.id ? `Edit ${staff.name}` : 'Add a staff member'}
      description={staff.id ? undefined : 'They receive an email with a temporary password and must change it at first sign-in.'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!f.name || !f.email || !f.title || !f.role} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        <Field label="Full name">
          <Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Work email">
          <Input type="email" value={f.email ?? ''} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Job title">
          <Input value={f.title ?? ''} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Front Office Agent" />
        </Field>
        <Field label="System role" hint="Decides which screens they can open">
          <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Department">
          <Input value={f.department ?? ''} onChange={(e) => setF({ ...f, department: e.target.value })} />
        </Field>
        <Field label="Phone">
          <Input value={f.phone ?? ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        <Field label="Start date">
          <Input type="date" allowEmpty value={f.startDate ?? ''} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
        </Field>
        <Field label="Monthly salary (₦)">
          <Input inputMode="numeric" value={f.salary ?? ''} onChange={(e) => setF({ ...f, salary: Number(e.target.value.replace(/\D/g, '')) || undefined })} />
        </Field>
        <Field label="Bank account">
          <Input value={f.bankAccount ?? ''} onChange={(e) => setF({ ...f, bankAccount: e.target.value })} />
        </Field>
        <Field label="Emergency contact">
          <Input value={f.emergencyContact ?? ''} onChange={(e) => setF({ ...f, emergencyContact: e.target.value })} />
        </Field>
      </div>
      {staff.id && <Checkbox className="mt-4" checked={f.active !== false} onChange={(v) => setF({ ...f, active: v })} label="Account active" sub="Deactivating signs them out everywhere and blocks sign-in. Their history stays in the audit log." />}
    </Modal>
  )
}
