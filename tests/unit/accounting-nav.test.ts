import { expect, test } from 'vitest'
import { navFor } from '@/components/staff/nav'

test('Accounting and My account have distinct breadcrumbs', () => {
  expect(navFor('/staff/accounting')?.item.label).toBe('Accounting')
  expect(navFor('/staff/account')?.item.label).toBe('My account')
})
