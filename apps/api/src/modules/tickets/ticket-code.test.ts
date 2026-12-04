import { describe, expect, it } from 'vitest'
import { tickets } from '../../db/schema'
import { seedReference } from '../../db/seed'
import { createTestDb, TEST_NOW } from '../../db/test-utils'
import { nextTicketCode } from './ticket-code'

const base = { customerId: 'cus-vejthara', contractId: 'ma-2569-014', priority: 3 }
const reportedAt = TEST_NOW.toISOString()
const ticket = (n: number) => ({ ...base, code: `ND-${n}`, title: `Ticket ${n}`, reportedAt })

describe('nextTicketCode เมื่อเลขเกิน 3 หลัก', () => {
  it('มี ND-1 ถึง ND-1000 แล้วเลขถัดไปคือ ND-1001', async () => {
    const db = createTestDb()
    await seedReference(db)

    for (let n = 1; n <= 1000; n += 200) {
      await db.insert(tickets).values(Array.from({ length: 200 }, (_, i) => ticket(n + i)))
    }

    expect(await nextTicketCode(db)).toBe('ND-1001')
  })
})
