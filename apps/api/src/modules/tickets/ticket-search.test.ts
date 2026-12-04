import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { seedReference, seedTickets } from '../../db/seed'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'

// การค้นหา กรอง และเรียงคิวงานผ่าน GET /api/tickets (AC-4)
// และสถานะ SLA ที่ส่งให้หน้าคิวงาน (AC-6 ยังใช้ legacy/sla.ts)
//
// Ticket ที่ยังไม่ปิดใน seedBasic ณ TEST_NOW
// ND-2038 รพ.เวชธารา Premium en_route   ถึงหน้างาน เกิน 10 นาที
// ND-2040 ศรีอักษร Standard new         ตอบรับ เหลือ 6 นาที
// ND-2042 รพ.เวชธารา Premium acknowledged ถึงหน้างาน เหลือ 25 นาที
// ND-2044 นภาลัย Premium in_progress (P4) แก้ไขเสร็จ เหลือ 2 วัน
// ND-2027 พฤกษาฟู้ดส์ Standard waiting_customer หยุดนับ
// และ ND-2001 นภาลัย ที่ปิดแล้ว

type App = ReturnType<typeof createApp>
type ListItem = {
  code: string
  sla: { state: string; label: string; target: string; remainingMinutes: number }
}
type ListJson = { items: ListItem[]; total: number }

const list = async (app: App, query = '') => {
  const res = await app.request(`/api/tickets${query}`)
  return { res, body: (await res.json()) as ListJson }
}

const codesOf = async (app: App, query = '') => {
  const { res, body } = await list(app, query)
  expect(res.status).toBe(200)
  expect(body.total).toBe(body.items.length)
  return body.items.map((t) => t.code)
}

describe('GET /api/tickets ค้นหาและกรอง (AC-4)', () => {
  let db: Db
  let app: App

  beforeEach(async () => {
    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  describe('ค้นหาด้วย q', () => {
    it.each([
      ['เลข Ticket', 'ND-2042', ['ND-2042']],
      ['เรื่อง', 'RAID', ['ND-2038']],
      ['ชื่อลูกค้า', 'เวชธารา', ['ND-2038', 'ND-2042']],
      ['เลขสัญญา', 'MA-2569-003', ['ND-2044']]
    ])('ค้นจาก%s "%s"', async (_label, q, expected) => {
      expect(await codesOf(app, `?q=${encodeURIComponent(q)}`)).toEqual(expected)
    })

    it('ไม่สนตัวพิมพ์เล็กใหญ่', async () => {
      expect(await codesOf(app, '?q=vpn')).toEqual(['ND-2040', 'ND-2044'])
      expect(await codesOf(app, '?q=nd-2042')).toEqual(['ND-2042'])
    })

    it('ตัดช่องว่างหัวท้ายของคำค้น', async () => {
      expect(await codesOf(app, `?q=${encodeURIComponent('  RAID  ')}`)).toEqual(['ND-2038'])
    })

    it.each(['%', '_'])('"%s" เป็นตัวอักษรธรรมดา ไม่ใช่ Wildcard', async (q) => {
      expect(await codesOf(app, `?q=${encodeURIComponent(q)}`)).toEqual([])
    })

    it.each(['', '   '])('คำค้น "%s" ถือว่าไม่ได้ค้น', async (q) => {
      expect(await codesOf(app, `?q=${encodeURIComponent(q)}`)).toHaveLength(5)
    })

    it('ไม่พบตอบ 200 พร้อมรายการว่าง', async () => {
      const { res, body } = await list(app, `?q=${encodeURIComponent('ไม่มี Ticket นี้')}`)

      expect(res.status).toBe(200)
      expect(body).toEqual({ items: [], total: 0 })
    })

    it('คำค้นยาวเกิน 100 ตัวอักษรตอบ 400', async () => {
      const { res } = await list(app, `?q=${'a'.repeat(101)}`)

      expect(res.status).toBe(400)
    })

    it('ค้นเฉพาะ Ticket ที่ยังไม่ปิด เว้นแต่ระบุ status=resolved', async () => {
      expect(await codesOf(app, '?q=ND-2001')).toEqual([])
      expect(await codesOf(app, '?q=ND-2001&status=resolved')).toEqual(['ND-2001'])
    })
  })

  describe('ตัวกรอง', () => {
    it('กรองตาม status', async () => {
      expect(await codesOf(app, '?status=waiting_customer')).toEqual(['ND-2027'])
      expect(await codesOf(app, '?status=resolved')).toEqual(['ND-2001'])
    })

    it('กรองตามระดับสัญญา (tier)', async () => {
      expect(await codesOf(app, '?tier=premium')).toEqual(['ND-2038', 'ND-2042', 'ND-2044'])
      expect(await codesOf(app, '?tier=standard')).toEqual(['ND-2040', 'ND-2027'])
      expect(await codesOf(app, '?tier=basic')).toEqual([])
    })

    it('กรองตามลูกค้า', async () => {
      expect(await codesOf(app, '?customerId=cus-vejthara')).toEqual(['ND-2038', 'ND-2042'])
    })

    it('ค่าว่างถือว่าไม่ได้กรอง', async () => {
      expect(await codesOf(app, '?status=&tier=&customerId=')).toHaveLength(5)
    })

    it('ใช้หลายตัวกรองพร้อมกันเป็นแบบ AND', async () => {
      expect(await codesOf(app, '?q=VPN&tier=premium')).toEqual(['ND-2044'])
      expect(await codesOf(app, '?customerId=cus-vejthara&status=en_route')).toEqual(['ND-2038'])
      expect(await codesOf(app, '?customerId=cus-vejthara&tier=standard')).toEqual([])
    })

    it.each([
      ['status', 'foo'],
      ['tier', 'gold']
    ])('%s=%s ตอบ 400 พร้อมข้อความภาษาไทย', async (key, value) => {
      const res = await app.request(`/api/tickets?${key}=${value}`)

      expect(res.status).toBe(400)
      const body = await res.json()
      expect(body.error.code).toBe('VALIDATION_ERROR')
      expect(body.error.message).toMatch(/^ข้อมูลไม่ถูกต้อง /)
    })
  })

  describe('ลำดับ', () => {
    it('เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป เกินอยู่บนสุด หยุดนับอยู่ท้าย', async () => {
      const { body } = await list(app)

      expect(body.items.map((t) => t.code)).toEqual([
        'ND-2038',
        'ND-2040',
        'ND-2042',
        'ND-2044',
        'ND-2027'
      ])
      expect(body.items[0]!.sla.remainingMinutes).toBeLessThan(0)
    })

    it('เวลาที่เหลือเท่ากันเรียงตามเลข Ticket (ตัวเลข ไม่ใช่ข้อความ)', async () => {
      const same = {
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title: 'เวลาเท่ากัน',
        priority: 2,
        status: 'new' as const,
        reportedAgo: 3
      }
      await seedTickets(
        db,
        [
          { ...same, code: 'ND-100' },
          { ...same, code: 'ND-99' }
        ],
        TEST_NOW
      )

      const codes = await codesOf(app, '?q=' + encodeURIComponent('เวลาเท่ากัน'))
      expect(codes).toEqual(['ND-99', 'ND-100'])
    })

    it('Ticket ที่หยุดนับหลายใบอยู่ท้ายสุดทั้งหมด', async () => {
      await seedTickets(
        db,
        [
          {
            code: 'ND-1500',
            customerId: 'cus-vejthara',
            contractId: 'ma-2569-014',
            title: 'รอลูกค้าเปิดห้อง Server',
            priority: 1,
            status: 'waiting_customer',
            pausedReason: 'รอลูกค้าเปิดห้อง Server',
            reportedAgo: 600,
            ackAfter: 5
          }
        ],
        TEST_NOW
      )

      const codes = await codesOf(app)
      expect(codes.slice(-2)).toEqual(['ND-1500', 'ND-2027'])
    })

    it('Ticket ที่ปิดแล้วเรียงจากเลขใหม่ไปเก่า (ตัวเลข)', async () => {
      const closed = {
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title: 'ปิดแล้ว',
        priority: 3,
        status: 'resolved' as const,
        reportedAgo: 600,
        ackAfter: 5,
        resolvedAfter: 60
      }
      await seedTickets(
        db,
        [
          { ...closed, code: 'ND-999' },
          { ...closed, code: 'ND-2003' }
        ],
        TEST_NOW
      )

      expect(await codesOf(app, '?status=resolved')).toEqual(['ND-2003', 'ND-2001', 'ND-999'])
    })
  })
})

describe('SLA ในคิวงาน (AC-6 ยังใช้ legacy/sla.ts)', () => {
  let app: App

  // ทุกใบรับแจ้งเมื่อ reportedAgo นาทีก่อน TEST_NOW
  beforeEach(async () => {
    const db = createTestDb()
    await seedReference(db)
    const base = { title: 'ทดสอบ SLA', priority: 2 }
    const premium = { ...base, customerId: 'cus-vejthara', contractId: 'ma-2569-014' }
    const standard = { ...base, customerId: 'cus-sriaksorn', contractId: 'ma-2569-021' }
    const basic = { ...base, customerId: 'cus-weerawat-law', contractId: 'ma-2569-027' }
    await seedTickets(
      db,
      [
        // Premium ตอบรับ 15 นาที
        { ...premium, code: 'ND-1', status: 'new', reportedAgo: 5 },
        { ...premium, code: 'ND-2', status: 'new', reportedAgo: 15 },
        // Premium แก้ไขเสร็จ 6 ชม. (360 นาที) ขอบ 25% = เหลือ 90 นาที
        { ...premium, code: 'ND-3', status: 'in_progress', reportedAgo: 269, ackAfter: 5 },
        { ...premium, code: 'ND-4', status: 'in_progress', reportedAgo: 270, ackAfter: 5 },
        // Standard ตอบรับ 30 นาที
        { ...standard, code: 'ND-5', status: 'new', reportedAgo: 25 },
        // Basic ถึงหน้างาน 1 วัน (legacy นับ 24 ชม.)
        {
          ...basic,
          code: 'ND-6',
          status: 'acknowledged',
          requiresOnsite: true,
          reportedAgo: 1500,
          ackAfter: 30
        },
        // P4 คำขอบริการ ทุกสัญญาแก้ไขเสร็จ 3 วัน แม้ต้องไปหน้างาน
        {
          ...basic,
          code: 'ND-7',
          priority: 4,
          status: 'in_progress',
          requiresOnsite: true,
          reportedAgo: 1440,
          ackAfter: 30
        },
        // รอลูกค้า หยุดนับ
        {
          ...standard,
          code: 'ND-8',
          status: 'waiting_customer',
          pausedReason: 'รออนุมัติ Downtime',
          reportedAgo: 100,
          ackAfter: 10
        }
      ],
      TEST_NOW
    )
    app = createApp({ db, now: () => TEST_NOW })
  })

  const slaOf = async (code: string) => {
    const { body } = await list(app)
    const item = body.items.find((t) => t.code === code)
    expect(item, `ไม่พบ ${code} ในคิวงาน`).toBeDefined()
    return item!.sla
  }

  it('Premium ตอบรับ ยังเหลือเวลามาก เป็น ok', async () => {
    expect(await slaOf('ND-1')).toMatchObject({
      state: 'ok',
      label: 'ตอบรับ เหลือ 10 นาที',
      target: 'SLA 15 นาที'
    })
  })

  it('เหลือศูนย์พอดีเป็น breach', async () => {
    expect(await slaOf('ND-2')).toMatchObject({ state: 'breach', remainingMinutes: 0 })
  })

  it('เหลือเกิน 25% เป็น ok และเหลือ 25% พอดีเป็น risk', async () => {
    expect(await slaOf('ND-3')).toMatchObject({ state: 'ok', remainingMinutes: 91 })
    expect(await slaOf('ND-4')).toMatchObject({
      state: 'risk',
      remainingMinutes: 90,
      label: 'แก้ไขเสร็จ เหลือ 1 ชม. 30 นาที'
    })
  })

  it('Standard ตอบรับ ใกล้เกินเป็น risk', async () => {
    expect(await slaOf('ND-5')).toMatchObject({
      state: 'risk',
      label: 'ตอบรับ เหลือ 5 นาที',
      target: 'SLA 30 นาที'
    })
  })

  it('Basic ถึงหน้างาน เกินแล้วเป็น breach', async () => {
    expect(await slaOf('ND-6')).toMatchObject({
      state: 'breach',
      remainingMinutes: -60,
      label: 'ถึงหน้างาน เกิน 1 ชม.'
    })
  })

  it('P4 ข้ามขั้นถึงหน้างานและใช้เป้า 3 วัน', async () => {
    expect(await slaOf('ND-7')).toMatchObject({
      state: 'ok',
      label: 'แก้ไขเสร็จ เหลือ 2 วัน',
      target: 'SLA 3 วัน'
    })
  })

  it('รอลูกค้าเป็น paused พร้อมเหตุผล', async () => {
    expect(await slaOf('ND-8')).toMatchObject({
      state: 'paused',
      label: 'หยุดนับ',
      target: 'รออนุมัติ Downtime'
    })
  })
})
