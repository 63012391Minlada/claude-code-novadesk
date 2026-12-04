import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { contracts, tickets, type NewTicket } from '../../db/schema'
import { seedReference } from '../../db/seed'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'
import { nextTicketCode } from './ticket-code'

// การรับแจ้งเหตุผ่าน POST /api/tickets (AC-1 ถึง AC-3)

type App = ReturnType<typeof createApp>
type ErrorJson = { error: { code: string; message: string } }

const validInput = {
  customerId: 'cus-vejthara',
  contractId: 'ma-2569-014',
  title: 'เครื่องพิมพ์ห้องจ่ายยาไม่พิมพ์',
  priority: 3,
  channel: 'phone',
  requiresOnsite: false
}

const postRaw = (app: App, body: string) =>
  app.request('/api/tickets', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body
  })

const post = (app: App, body: unknown) => postRaw(app, JSON.stringify(body))

const countTickets = async (db: Db) => (await db.select().from(tickets)).length

/** ใส่ Ticket ตามเลขที่กำหนด (ข้อมูลขั้นต่ำ) แบ่งเป็นชุดเพื่อไม่ให้เกินจำนวนพารามิเตอร์ของ SQLite */
const insertCodes = async (db: Db, codes: string[]) => {
  const rows: NewTicket[] = codes.map((code) => ({
    code,
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    title: `Ticket ${code}`,
    priority: 3,
    status: 'resolved',
    reportedAt: TEST_NOW.toISOString()
  }))
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(tickets).values(rows.slice(i, i + 200))
  }
}

describe('POST /api/tickets', () => {
  let db: Db
  let app: App

  beforeEach(async () => {
    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  describe('AC-1 รับข้อมูลการแจ้งเหตุ', () => {
    it('สร้าง Ticket ได้ ตอบ 201 พร้อมข้อมูลที่ส่งไป', async () => {
      const res = await post(app, { ...validInput, requiresOnsite: true })

      expect(res.status).toBe(201)
      const body = await res.json()
      expect(body).toMatchObject({
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title: 'เครื่องพิมพ์ห้องจ่ายยาไม่พิมพ์',
        priority: 3,
        channel: 'phone',
        requiresOnsite: true
      })
    })

    it.each(['phone', 'email', 'line', 'portal'])('รับช่องทางแจ้ง %s', async (channel) => {
      const res = await post(app, { ...validInput, channel })

      expect(res.status).toBe(201)
      expect((await res.json()).channel).toBe(channel)
    })

    it.each([1, 4])('รับระดับความสำคัญ P%i', async (priority) => {
      const res = await post(app, { ...validInput, priority })

      expect(res.status).toBe(201)
      expect((await res.json()).priority).toBe(priority)
    })

    it('ไม่ส่ง requiresOnsite ถือว่าไม่ต้องไปหน้างาน', async () => {
      const input: Record<string, unknown> = { ...validInput }
      delete input.requiresOnsite
      const res = await post(app, input)

      expect(res.status).toBe(201)
      expect((await res.json()).requiresOnsite).toBe(false)
    })

    it('เรื่องยาว 200 ตัวอักษรบันทึกได้ และตัดช่องว่างหัวท้าย', async () => {
      const title = 'ก'.repeat(200)
      const res = await post(app, { ...validInput, title: `  ${title}  ` })

      expect(res.status).toBe(201)
      expect((await res.json()).title).toBe(title)
    })

    it('Ticket ที่สร้างแล้วอยู่ในคิวงานทันที', async () => {
      const created = await (await post(app, validInput)).json()
      const list = await (await app.request('/api/tickets')).json()

      expect(list.items.map((t: { code: string }) => t.code)).toContain(created.code)
    })

    it.each([
      ['customerId', 'ต้องเลือกลูกค้า'],
      ['contractId', 'ต้องเลือกสัญญา'],
      ['title', 'ต้องระบุเรื่อง'],
      ['priority', 'ระดับความสำคัญต้องเป็นเลขจำนวนเต็ม 1-4'],
      ['channel', 'ช่องทางแจ้งต้องเป็น phone, email, line หรือ portal']
    ])('ไม่ส่ง %s ตอบ 400 พร้อมข้อความ "%s"', async (field, message) => {
      const input: Record<string, unknown> = { ...validInput }
      delete input[field]
      const res = await post(app, input)

      expect(res.status).toBe(400)
      const body: ErrorJson = await res.json()
      expect(body.error.code).toBe('VALIDATION_ERROR')
      expect(body.error.message).toContain(message)
    })

    it.each([
      ['customerId', 123, 'ต้องเลือกลูกค้า'],
      ['contractId', null, 'ต้องเลือกสัญญา'],
      ['title', 42, 'ต้องระบุเรื่อง'],
      ['priority', '2', 'ระดับความสำคัญต้องเป็นเลขจำนวนเต็ม 1-4'],
      ['priority', 0, 'ระดับความสำคัญต้องเป็นเลขจำนวนเต็ม 1-4'],
      ['priority', 5, 'ระดับความสำคัญต้องเป็นเลขจำนวนเต็ม 1-4'],
      ['priority', 1.5, 'ระดับความสำคัญต้องเป็นเลขจำนวนเต็ม 1-4'],
      ['channel', 'fax', 'ช่องทางแจ้งต้องเป็น phone, email, line หรือ portal'],
      ['requiresOnsite', 'yes', 'ค่าต้องไปหน้างานต้องเป็น true หรือ false'],
      ['title', '   ', 'ต้องระบุเรื่อง'],
      ['title', 'ก'.repeat(201), 'เรื่องยาวเกิน 200 ตัวอักษร'],
      ['customerId', '', 'ต้องเลือกลูกค้า']
    ])('%s เป็น %j ตอบ 400 พร้อมข้อความ "%s"', async (field, value, message) => {
      const res = await post(app, { ...validInput, [field]: value })

      expect(res.status).toBe(400)
      const body: ErrorJson = await res.json()
      expect(body.error.code).toBe('VALIDATION_ERROR')
      expect(body.error.message).toContain(message)
    })

    it('JSON เสียตอบ 400 INVALID_JSON', async () => {
      const res = await postRaw(app, '{"title": ')

      expect(res.status).toBe(400)
      const body: ErrorJson = await res.json()
      expect(body.error.code).toBe('INVALID_JSON')
      expect(body.error.message).toBe('อ่านข้อมูลไม่ได้ ตรวจว่าส่ง JSON ที่ถูกต้อง')
    })

    it('ส่ง JSON ที่ไม่ใช่ Object ตอบ 400', async () => {
      const res = await post(app, ['ไม่ใช่ Object'])

      expect(res.status).toBe(400)
      expect(((await res.json()) as ErrorJson).error.code).toBe('VALIDATION_ERROR')
    })

    it('ข้อมูลไม่ผ่านแล้วไม่มี Ticket เพิ่ม', async () => {
      const before = await countTickets(db)
      await post(app, { ...validInput, priority: 9 })

      expect(await countTickets(db)).toBe(before)
    })
  })

  describe('AC-2 ตรวจสัญญา', () => {
    const expect422 = async (res: Response, code: string, message?: string) => {
      expect(res.status).toBe(422)
      const body: ErrorJson = await res.json()
      expect(body.error.code).toBe(code)
      if (message) expect(body.error.message).toBe(message)
      return body
    }

    it('สัญญาสิ้นสุดแล้วตอบ 422 ด้วยข้อความตาม design.md', async () => {
      const res = await post(app, {
        ...validInput,
        customerId: 'cus-pruksa-foods',
        contractId: 'ma-2568-031'
      })

      await expect422(
        res,
        'CONTRACT_EXPIRED',
        'บันทึกไม่ได้ สัญญา MA-2568-031 สิ้นสุดแล้วเมื่อ 30 ก.ย. 2569 เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า'
      )
    })

    it('สัญญาไม่ใช่ของลูกค้ารายนี้ตอบ 422', async () => {
      const res = await post(app, { ...validInput, contractId: 'ma-2569-003' })

      await expect422(
        res,
        'CONTRACT_CUSTOMER_MISMATCH',
        'บันทึกไม่ได้ สัญญา MA-2569-003 ไม่ใช่สัญญาของ รพ.เวชธารา เลือกสัญญาของลูกค้ารายนี้'
      )
    })

    it('ไม่พบสัญญาตอบ 422', async () => {
      const res = await post(app, { ...validInput, contractId: 'ma-9999-999' })

      await expect422(
        res,
        'CONTRACT_NOT_FOUND',
        'บันทึกไม่ได้ ไม่พบสัญญารหัส ma-9999-999 เลือกสัญญาจากรายการของลูกค้าอีกครั้ง'
      )
    })

    it('ไม่พบลูกค้าตอบ 422', async () => {
      const res = await post(app, { ...validInput, customerId: 'cus-unknown' })

      await expect422(
        res,
        'CUSTOMER_NOT_FOUND',
        'บันทึกไม่ได้ ไม่พบลูกค้ารหัส cus-unknown เลือกลูกค้าจากรายการอีกครั้ง'
      )
    })

    it('สัญญายังไม่เริ่มตอบ 422', async () => {
      await db.insert(contracts).values({
        id: 'ma-2570-001',
        number: 'MA-2570-001',
        customerId: 'cus-vejthara',
        tier: 'standard',
        startDate: '2027-01-01',
        endDate: '2027-12-31'
      })
      const res = await post(app, { ...validInput, contractId: 'ma-2570-001' })

      await expect422(
        res,
        'CONTRACT_NOT_STARTED',
        'บันทึกไม่ได้ สัญญา MA-2570-001 เริ่มใช้งานวันที่ 1 ม.ค. 2570 เลือกสัญญาที่ใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า'
      )
    })

    it('หน้างานของลูกค้ารายนี้บันทึกได้', async () => {
      const res = await post(app, { ...validInput, siteId: 'site-vejthara-opd' })

      expect(res.status).toBe(201)
      expect((await res.json()).siteId).toBe('site-vejthara-opd')
    })

    it('หน้างานของลูกค้ารายอื่นตอบ 422', async () => {
      const res = await post(app, { ...validInput, siteId: 'site-napalai-bangna' })

      await expect422(
        res,
        'SITE_CUSTOMER_MISMATCH',
        'บันทึกไม่ได้ หน้างาน สำนักงานใหญ่ บางนา ไม่ใช่ของ รพ.เวชธารา เลือกหน้างานของลูกค้ารายนี้'
      )
    })

    it('ไม่พบหน้างานตอบ 422', async () => {
      const res = await post(app, { ...validInput, siteId: 'site-unknown' })

      await expect422(res, 'SITE_NOT_FOUND')
    })

    it('ตอบ 422 แล้วไม่มี Ticket เพิ่ม', async () => {
      const before = await countTickets(db)
      await post(app, { ...validInput, customerId: 'cus-pruksa-foods', contractId: 'ma-2568-031' })
      await post(app, { ...validInput, contractId: 'ma-2569-003' })

      expect(await countTickets(db)).toBe(before)
    })

    describe('ขอบวันที่ตามเวลาประเทศไทย (UTC+7)', () => {
      // ma-2569-003 ของ บจ. นภาลัยโลจิสติกส์ ใช้ได้ 1 ม.ค. ถึง 31 ธ.ค. 2569
      const napalai = {
        ...validInput,
        customerId: 'cus-napalai-logis',
        contractId: 'ma-2569-003'
      }
      // ma-2569-027 ของ สนง.กฎหมายวีรวัฒน์ เริ่ม 1 ก.ค. 2569
      const weerawat = {
        ...validInput,
        customerId: 'cus-weerawat-law',
        contractId: 'ma-2569-027'
      }
      const at = (iso: string) => createApp({ db, now: () => new Date(iso) })

      it('วันสุดท้ายของสัญญา 23:59 น. ยังบันทึกได้', async () => {
        const res = await post(at('2026-12-31T16:59:00.000Z'), napalai)
        expect(res.status).toBe(201)
      })

      it('วันถัดจากวันสิ้นสุด 00:00 น. ตอบ 422', async () => {
        const res = await post(at('2026-12-31T17:00:00.000Z'), napalai)
        await expect422(res, 'CONTRACT_EXPIRED')
      })

      it('ก่อนวันเริ่มสัญญา 23:59 น. ตอบ 422', async () => {
        const res = await post(at('2026-06-30T16:59:00.000Z'), weerawat)
        await expect422(res, 'CONTRACT_NOT_STARTED')
      })

      it('วันเริ่มสัญญา 00:00 น. บันทึกได้', async () => {
        const res = await post(at('2026-06-30T17:00:00.000Z'), weerawat)
        expect(res.status).toBe(201)
      })
    })
  })

  describe('AC-3 เลข Ticket สถานะ และเวลารับแจ้ง', () => {
    it('ได้เลขถัดไป สถานะ new และบันทึกเวลารับแจ้ง', async () => {
      const res = await post(app, validInput)

      expect(res.status).toBe(201)
      const body = await res.json()
      expect(body.code).toMatch(/^ND-\d+$/)
      expect(body.code).toBe('ND-2045')
      expect(body.status).toBe('new')
      expect(body.reportedAt).toBe(TEST_NOW.toISOString())
      expect(body.acknowledgedAt).toBeNull()
    })

    it('บันทึกเหตุการณ์ "รับแจ้งเหตุ" ในประวัติ', async () => {
      await post(app, validInput)
      const detail = await (await app.request('/api/tickets/ND-2045')).json()

      expect(detail.events).toHaveLength(1)
      expect(detail.events[0]).toMatchObject({
        kind: 'system',
        body: 'รับแจ้งเหตุ ND-2045',
        createdAt: TEST_NOW.toISOString()
      })
    })

    it('รับแจ้งพร้อมกัน 2 รายการได้เลขไม่ซ้ำกัน', async () => {
      const [a, b] = await Promise.all([
        post(app, validInput),
        post(app, { ...validInput, title: 'Wi-Fi ห้องประชุมใช้ไม่ได้' })
      ])

      expect([a.status, b.status]).toEqual([201, 201])
      const codes = [(await a.json()).code, (await b.json()).code]
      expect(new Set(codes).size).toBe(2)
    })
  })
})

describe('nextTicketCode', () => {
  let db: Db

  beforeEach(async () => {
    db = createTestDb()
    await seedReference(db)
  })

  it('ใช้เลข ND-1 เมื่อยังไม่มี Ticket', async () => {
    expect(await nextTicketCode(db)).toBe('ND-1')
  })

  it('มี ND-1 ถึง ND-1000 ได้ ND-1001 (docs/issues/001)', async () => {
    await insertCodes(
      db,
      Array.from({ length: 1000 }, (_, i) => `ND-${i + 1}`)
    )

    expect(await nextTicketCode(db)).toBe('ND-1001')
  })

  it('มี ND-9 และ ND-10 ได้ ND-11', async () => {
    await insertCodes(db, ['ND-9', 'ND-10'])

    expect(await nextTicketCode(db)).toBe('ND-11')
  })

  it('มี ND-9999 และ ND-10000 ได้ ND-10001', async () => {
    await insertCodes(db, ['ND-9999', 'ND-10000'])

    expect(await nextTicketCode(db)).toBe('ND-10001')
  })

  it('ข้ามเลขที่ไม่ตรงรูปแบบ', async () => {
    await insertCodes(db, ['ND-5', 'ND-ABC'])

    expect(await nextTicketCode(db)).toBe('ND-6')
  })
})
