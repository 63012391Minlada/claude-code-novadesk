import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  THAI_MONTHS,
  formatThaiDate,
  formatThaiTime,
  priorityLabel,
  sortByCodeDesc,
  statusLabel,
  tierLabel,
  toCsv,
  toTicketRow,
  validateTicket
} from './ticket-utils'

// Characterization Test ของ legacy/ticket-utils.ts
// บันทึกพฤติกรรมปัจจุบันไว้ก่อน Refactor ไม่ได้บอกว่าพฤติกรรมนั้นถูก
// กรณีที่ดูเหมือนบั๊กแต่ยังเป็นแบบนี้อยู่ ทำเครื่องหมาย // พฤติกรรมเดิม

const now = '2026-12-03T07:00:00.000Z' // พฤหัสบดี 3 ธ.ค. 2569 เวลา 14:00 น. (เวลาประเทศไทย)
const minutesAgo = (m: number) => new Date(Date.parse(now) - m * 60_000).toISOString()

describe('THAI_MONTHS', () => {
  it('มีชื่อเดือนไทยแบบย่อ 12 เดือน', () => {
    expect(THAI_MONTHS).toEqual([
      'ม.ค.',
      'ก.พ.',
      'มี.ค.',
      'เม.ย.',
      'พ.ค.',
      'มิ.ย.',
      'ก.ค.',
      'ส.ค.',
      'ก.ย.',
      'ต.ค.',
      'พ.ย.',
      'ธ.ค.'
    ])
  })

  it('เป็น Array ที่แก้ไขได้จากภายนอก', () => {
    // พฤติกรรมเดิม: ไม่ได้ freeze ผู้เรียกแก้ค่าแล้วกระทบ formatThaiDate ได้
    expect(Object.isFrozen(THAI_MONTHS)).toBe(false)
  })
})

describe('statusLabel', () => {
  it.each([
    ['new', 'ใหม่'],
    ['acknowledged', 'ตอบรับแล้ว'],
    ['in_progress', 'กำลังแก้ไข'],
    ['en_route', 'ช่างกำลังเดินทาง'],
    ['waiting_customer', 'รอลูกค้า'],
    ['resolved', 'แก้ไขแล้ว']
  ])('%s → %s', (status, label) => {
    expect(statusLabel(status)).toBe(label)
  })

  it('สถานะที่ไม่รู้จักคืนค่าเดิม', () => {
    // พฤติกรรมเดิม: ไม่แจ้ง Error ผู้ใช้จะเห็นรหัสสถานะภาษาอังกฤษ
    expect(statusLabel('closed')).toBe('closed')
    expect(statusLabel(undefined)).toBeUndefined()
  })
})

describe('priorityLabel', () => {
  it.each([
    [1, 'P1 วิกฤต'],
    [2, 'P2 สูง'],
    [3, 'P3 ปานกลาง'],
    [4, 'P4 คำขอบริการ']
  ])('%i → %s', (level, label) => {
    expect(priorityLabel(level)).toBe(label)
  })

  it('รับตัวเลขที่เป็นข้อความได้เพราะเทียบด้วย ==', () => {
    // พฤติกรรมเดิม
    expect(priorityLabel('1')).toBe('P1 วิกฤต')
  })

  it('ค่านอกช่วงต่อ P เข้ากับค่านั้นตรง ๆ', () => {
    // พฤติกรรมเดิม: ไม่ตรวจช่วง ได้ป้ายที่ไม่มีความหมาย
    expect(priorityLabel(5)).toBe('P5')
    expect(priorityLabel(0)).toBe('P0')
    expect(priorityLabel(undefined)).toBe('Pundefined')
  })
})

describe('tierLabel', () => {
  it.each([
    ['premium', 'Premium'],
    ['standard', 'Standard'],
    ['basic', 'Basic']
  ])('%s → %s', (tier, label) => {
    expect(tierLabel(tier)).toBe(label)
  })

  it('ระดับที่ไม่รู้จักหรือตัวพิมพ์ต่างกันคืนค่าเดิม', () => {
    // พฤติกรรมเดิม: เทียบแบบตรงตัวพิมพ์ และไม่แจ้ง Error
    expect(tierLabel('PREMIUM')).toBe('PREMIUM')
    expect(tierLabel('gold')).toBe('gold')
    expect(tierLabel(undefined)).toBeUndefined()
  })
})

describe('formatThaiDate', () => {
  it('วันที่แบบ YYYY-MM-DD ถือเป็นเที่ยงคืนเวลาประเทศไทย', () => {
    expect(formatThaiDate('2026-09-30')).toBe('30 ก.ย. 2569')
    expect(formatThaiDate('2027-01-01')).toBe('1 ม.ค. 2570')
  })

  it('เวลาแบบ ISO แปลงเป็นเวลาประเทศไทย (UTC+7) ก่อน', () => {
    expect(formatThaiDate(now)).toBe('3 ธ.ค. 2569')
    // 17:30 UTC วันที่ 31 ธ.ค. คือ 00:30 น. วันที่ 1 ม.ค. ของปีถัดไปในประเทศไทย
    expect(formatThaiDate('2026-12-31T17:30:00.000Z')).toBe('1 ม.ค. 2570')
    expect(formatThaiDate('2026-12-31T16:59:00.000Z')).toBe('31 ธ.ค. 2569')
  })

  it('รับ Date และ Timestamp ตัวเลขได้', () => {
    expect(formatThaiDate(new Date(now))).toBe('3 ธ.ค. 2569')
    expect(formatThaiDate(Date.parse(now))).toBe('3 ธ.ค. 2569')
  })

  it('ค่าว่างคืนข้อความว่าง', () => {
    expect(formatThaiDate('')).toBe('')
    expect(formatThaiDate(null)).toBe('')
    expect(formatThaiDate(undefined)).toBe('')
  })

  it('Timestamp 0 ถือเป็นค่าว่าง', () => {
    // พฤติกรรมเดิม: ตรวจด้วย !value จึงไม่แสดง 1 ม.ค. 2513
    expect(formatThaiDate(0)).toBe('')
  })

  it('ค่าที่ไม่ใช่วันที่ได้ข้อความ NaN แทน Error', () => {
    // พฤติกรรมเดิม
    expect(formatThaiDate('abc')).toBe('NaN undefined NaN')
    // พฤติกรรมเดิม: ยาว 10 ตัวอักษรจึงถูกเดาว่าเป็น YYYY-MM-DD
    expect(formatThaiDate('30/09/2026')).toBe('NaN undefined NaN')
  })
})

describe('formatThaiTime', () => {
  it('แสดงเวลาประเทศไทยแบบ HH:MM เติม 0 ข้างหน้า', () => {
    expect(formatThaiTime('2026-12-03T07:05:00.000Z')).toBe('14:05')
    expect(formatThaiTime('2026-12-03T02:00:00.000Z')).toBe('09:00')
  })

  it('ตัดวินาทีทิ้ง ไม่ปัดขึ้น', () => {
    expect(formatThaiTime('2026-12-03T07:05:59.000Z')).toBe('14:05')
  })

  it('ข้ามเที่ยงคืนตามเวลาประเทศไทย', () => {
    expect(formatThaiTime('2026-12-03T17:00:00.000Z')).toBe('00:00')
  })

  it('วันที่แบบ YYYY-MM-DD ถือเป็นเที่ยงคืน UTC จึงได้ 07:00', () => {
    // พฤติกรรมเดิม: ไม่สอดคล้องกับ formatThaiDate ที่ถือเป็นเที่ยงคืนเวลาประเทศไทย
    expect(formatThaiTime('2026-09-30')).toBe('07:00')
  })

  it('ค่าว่างและ Timestamp 0 คืนข้อความว่าง', () => {
    expect(formatThaiTime('')).toBe('')
    expect(formatThaiTime(null)).toBe('')
    // พฤติกรรมเดิม
    expect(formatThaiTime(0)).toBe('')
  })

  it('ค่าที่ไม่ใช่วันที่ได้ NaN:NaN แทน Error', () => {
    // พฤติกรรมเดิม
    expect(formatThaiTime('abc')).toBe('NaN:NaN')
  })
})

describe('toTicketRow', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  // รูปแบบเดียวกับผล Query แบบ Join ใน ticket-service.ts (ND-2042 ในข้อมูลเทสต์)
  const joinedRow = () => ({
    ticket: {
      id: 42,
      code: 'ND-2042',
      title: 'Wi-Fi ชั้น 3 อาคารผู้ป่วยนอกใช้งานไม่ได้',
      description: 'ผู้ป่วยต่อ Wi-Fi ไม่ได้',
      priority: 2,
      status: 'acknowledged',
      requiresOnsite: true,
      channel: 'phone',
      engineerId: 'eng-wichai',
      reportedAt: minutesAgo(95),
      acknowledgedAt: minutesAgo(88),
      onsiteAt: null,
      resolvedAt: null
    },
    customer: { id: 'cus-vejthara', name: 'รพ.เวชธารา', shortName: 'เวชธารา' },
    contract: {
      id: 'ma-2569-014',
      number: 'MA-2569-014',
      tier: 'premium',
      startDate: '2026-01-01',
      endDate: '2026-12-31'
    },
    engineer: { id: 'eng-wichai', name: 'วิชัย สายทอง', initials: 'วส', phone: '081-000-0000' }
  })

  it('ประกอบแถวของคิวงานพร้อมป้ายภาษาไทยและ SLA', () => {
    expect(toTicketRow(joinedRow(), now)).toEqual({
      id: 42,
      code: 'ND-2042',
      title: 'Wi-Fi ชั้น 3 อาคารผู้ป่วยนอกใช้งานไม่ได้',
      priority: 2,
      priorityLabel: 'P2 สูง',
      status: 'acknowledged',
      statusLabel: 'ตอบรับแล้ว',
      requiresOnsite: true,
      reportedAt: minutesAgo(95),
      reportedAtText: '3 ธ.ค. 2569 12:25',
      customer: { id: 'cus-vejthara', name: 'รพ.เวชธารา' },
      contract: { id: 'ma-2569-014', number: 'MA-2569-014', tier: 'premium', tierLabel: 'Premium' },
      engineer: { id: 'eng-wichai', name: 'วิชัย สายทอง', initials: 'วส' },
      sla: {
        stage: 'onsite',
        stageName: 'ถึงหน้างาน',
        state: 'risk',
        remainingMinutes: 25,
        usedPercent: 79,
        label: 'ถึงหน้างาน เหลือ 25 นาที',
        target: 'SLA 2 ชม.'
      }
    })
  })

  it('ไม่ส่งฟิลด์ที่ไม่ได้เลือกไว้ เช่น description และ channel', () => {
    const row = toTicketRow(joinedRow(), now)

    expect(row).not.toHaveProperty('description')
    // พฤติกรรมเดิม: channel ที่เพิ่มใน Migration 0002 ไม่ถูกส่งไปในรายการ
    expect(row).not.toHaveProperty('channel')
  })

  it('ยังไม่มีช่าง (engineer เป็น null หรือ id เป็น null จาก Left Join) ได้ engineer เป็น null', () => {
    expect(toTicketRow({ ...joinedRow(), engineer: null }, now).engineer).toBeNull()
    expect(
      toTicketRow({ ...joinedRow(), engineer: { id: null, name: null, initials: null } }, now)
        .engineer
    ).toBeNull()
  })

  it('แปลง requiresOnsite เป็น boolean', () => {
    const base = joinedRow()
    const withOnsite = (value: unknown) =>
      toTicketRow({ ...base, ticket: { ...base.ticket, requiresOnsite: value } }, now)

    expect(withOnsite(1).requiresOnsite).toBe(true)
    expect(withOnsite(0).requiresOnsite).toBe(false)
    expect(withOnsite(undefined).requiresOnsite).toBe(false)
  })

  it('Ticket ที่แก้ไขแล้วได้ SLA แบบแก้ไขแล้ว', () => {
    const base = joinedRow()
    const row = toTicketRow({ ...base, ticket: { ...base.ticket, status: 'resolved' } }, now)

    expect(row.statusLabel).toBe('แก้ไขแล้ว')
    expect(row.sla).toEqual({
      stage: null,
      stageName: '',
      state: 'ok',
      remainingMinutes: 0,
      usedPercent: 100,
      label: 'แก้ไขแล้ว',
      target: ''
    })
  })

  it('ไม่ส่ง now จะใช้เวลาปัจจุบันของเครื่อง', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(now))

    expect(toTicketRow(joinedRow()).sla.remainingMinutes).toBe(25)
  })

  it('ไม่มีเวลารับแจ้ง reportedAtText เป็นช่องว่าง 1 ตัว', () => {
    const base = joinedRow()
    const row = toTicketRow({ ...base, ticket: { ...base.ticket, reportedAt: null } }, now)

    // พฤติกรรมเดิม: ต่อข้อความว่าง 2 ส่วนด้วยช่องว่าง
    expect(row.reportedAtText).toBe(' ')
  })

  it('ระดับสัญญาที่ไม่รู้จักทำให้ล้มด้วย TypeError', () => {
    const base = joinedRow()

    // พฤติกรรมเดิม: calcSla หาเป้าหมายของระดับสัญญาไม่เจอ
    expect(() =>
      toTicketRow({ ...base, contract: { ...base.contract, tier: 'gold' } }, now)
    ).toThrow(TypeError)
  })

  it('ไม่มีข้อมูลสัญญาทำให้ล้มด้วย TypeError', () => {
    // พฤติกรรมเดิม: ไม่ตรวจข้อมูลขาเข้า
    expect(() => toTicketRow({ ...joinedRow(), contract: null }, now)).toThrow(TypeError)
  })
})

describe('validateTicket', () => {
  const valid = {
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    title: 'เครื่องพิมพ์ห้องจ่ายยาไม่พิมพ์',
    priority: 3
  }

  it('ข้อมูลครบคืนรายการว่าง', () => {
    expect(validateTicket(valid)).toEqual([])
  })

  it('ไม่มีข้อมูลคืน Error เดียว', () => {
    expect(validateTicket(null)).toEqual(['ไม่มีข้อมูล'])
    expect(validateTicket(undefined)).toEqual(['ไม่มีข้อมูล'])
  })

  it('Object ว่างคืน Error ทุกช่องตามลำดับ', () => {
    expect(validateTicket({})).toEqual([
      'ต้องระบุเรื่อง',
      'ต้องระบุลูกค้า',
      'ต้องระบุสัญญา',
      'ต้องระบุระดับความสำคัญ'
    ])
  })

  it('เรื่องที่มีแต่ช่องว่างถือว่าไม่ได้ระบุ', () => {
    expect(validateTicket({ ...valid, title: '   ' })).toEqual(['ต้องระบุเรื่อง'])
  })

  it('เรื่องยาว 200 ตัวอักษรผ่าน 201 ตัวอักษรไม่ผ่าน', () => {
    expect(validateTicket({ ...valid, title: 'ก'.repeat(200) })).toEqual([])
    expect(validateTicket({ ...valid, title: 'ก'.repeat(201) })).toEqual(['เรื่องยาวเกิน 200 ตัวอักษร'])
  })

  it('เรื่องที่เป็นช่องว่าง 201 ตัวได้ Error 2 ข้อ', () => {
    // พฤติกรรมเดิม: นับความยาวก่อน trim
    expect(validateTicket({ ...valid, title: ' '.repeat(201) })).toEqual([
      'ต้องระบุเรื่อง',
      'เรื่องยาวเกิน 200 ตัวอักษร'
    ])
  })

  it('ระดับความสำคัญนอกช่วง 1-4 ไม่ผ่าน', () => {
    expect(validateTicket({ ...valid, priority: 0 })).toEqual(['ระดับความสำคัญต้องเป็น 1-4'])
    expect(validateTicket({ ...valid, priority: 5 })).toEqual(['ระดับความสำคัญต้องเป็น 1-4'])
  })

  it('ระดับความสำคัญเป็น null ถือว่าไม่ได้ระบุ', () => {
    expect(validateTicket({ ...valid, priority: null })).toEqual(['ต้องระบุระดับความสำคัญ'])
  })

  it('ระดับความสำคัญที่ไม่ใช่จำนวนเต็มหรือไม่ใช่ตัวเลขผ่านได้', () => {
    // พฤติกรรมเดิม: ไม่ตรวจว่าเป็นจำนวนเต็ม
    expect(validateTicket({ ...valid, priority: 2.5 })).toEqual([])
    // พฤติกรรมเดิม: 'abc' < 1 และ 'abc' > 4 เป็น false ทั้งคู่
    expect(validateTicket({ ...valid, priority: 'abc' })).toEqual([])
    // พฤติกรรมเดิม
    expect(validateTicket({ ...valid, priority: '3' })).toEqual([])
  })

  it('เรื่องที่ไม่ใช่ข้อความทำให้ล้มด้วย TypeError', () => {
    // พฤติกรรมเดิม: เรียก .trim() โดยไม่ตรวจชนิดข้อมูล
    expect(() => validateTicket({ ...valid, title: 123 })).toThrow(TypeError)
  })
})

describe('toCsv', () => {
  const HEADER = 'code,title,customer,contract,tier,priority,status,sla\n'
  const csvRow = (overrides: Record<string, unknown> = {}) => ({
    code: 'ND-2042',
    title: 'Wi-Fi ชั้น 3 ใช้งานไม่ได้',
    customer: { name: 'รพ.เวชธารา' },
    contract: { number: 'MA-2569-014', tier: 'premium' },
    priority: 2,
    status: 'acknowledged',
    sla: { label: 'ถึงหน้างาน เหลือ 25 นาที' },
    ...overrides
  })

  it('ไม่มีแถวได้เฉพาะหัวตาราง', () => {
    expect(toCsv([])).toBe(HEADER)
  })

  it('ใส่เครื่องหมายคำพูดเฉพาะ title และขึ้นบรรทัดด้วย \\n', () => {
    expect(toCsv([csvRow(), csvRow({ code: 'ND-2044', priority: 4, status: 'new' })])).toBe(
      HEADER +
        'ND-2042,"Wi-Fi ชั้น 3 ใช้งานไม่ได้",รพ.เวชธารา,MA-2569-014,premium,2,acknowledged,ถึงหน้างาน เหลือ 25 นาที\n' +
        'ND-2044,"Wi-Fi ชั้น 3 ใช้งานไม่ได้",รพ.เวชธารา,MA-2569-014,premium,4,new,ถึงหน้างาน เหลือ 25 นาที\n'
    )
  })

  it('เครื่องหมายคำพูดใน title ถูก escape เป็น ""', () => {
    expect(toCsv([csvRow({ title: 'จอ "ฟ้า" ทั้งแผนก' })])).toContain('"จอ ""ฟ้า"" ทั้งแผนก"')
  })

  it('ชื่อลูกค้าที่มีจุลภาคทำให้คอลัมน์เลื่อน', () => {
    const line = toCsv([csvRow({ customer: { name: 'บจ. นภาลัย, สาขาบางนา' } })]).split('\n')[1]!

    // พฤติกรรมเดิม: ไม่ใส่เครื่องหมายคำพูดให้ customer จึงได้ 9 คอลัมน์แทน 8
    expect(line.split(',')).toHaveLength(9)
  })

  it('ไม่ป้องกันสูตร Spreadsheet ในชื่อลูกค้า', () => {
    // พฤติกรรมเดิม: CSV Injection ค่าที่ขึ้นต้นด้วย = จะถูกเปิดเป็นสูตรใน Excel
    expect(toCsv([csvRow({ customer: { name: '=1+1' } })])).toContain(',=1+1,')
  })

  it('title ที่ไม่มีค่าเขียนเป็นคำว่า undefined', () => {
    // พฤติกรรมเดิม
    expect(toCsv([csvRow({ title: undefined })])).toContain('ND-2042,"undefined",')
  })
})

describe('sortByCodeDesc', () => {
  const codes = (rows: { code: string }[]) => rows.map((row) => row.code)

  it('เรียงรหัสที่มีจำนวนหลักเท่ากันจากใหม่ไปเก่า', () => {
    const rows = [{ code: 'ND-2040' }, { code: 'ND-2044' }, { code: 'ND-2038' }]

    expect(codes(sortByCodeDesc(rows))).toEqual(['ND-2044', 'ND-2040', 'ND-2038'])
  })

  it('เทียบเป็นข้อความ ND-999 จึงอยู่ก่อน ND-1000', () => {
    const rows = [{ code: 'ND-1000' }, { code: 'ND-999' }, { code: 'ND-1001' }]

    // พฤติกรรมเดิม: บั๊กแบบเดียวกับ docs/issues/001 ที่ถูกต้องคือ ND-1001, ND-1000, ND-999
    expect(codes(sortByCodeDesc(rows))).toEqual(['ND-999', 'ND-1001', 'ND-1000'])
  })

  it('เรียงใน Array เดิมและคืน Array ตัวเดิม', () => {
    const rows = [{ code: 'ND-1' }, { code: 'ND-3' }, { code: 'ND-2' }]

    const sorted = sortByCodeDesc(rows)

    // พฤติกรรมเดิม: แก้ Array ของผู้เรียกด้วย
    expect(sorted).toBe(rows)
    expect(codes(rows)).toEqual(['ND-3', 'ND-2', 'ND-1'])
  })
})
