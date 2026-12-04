import type { ContractTier, TicketStatus } from '../../db/schema'
import { calcSla } from '../../legacy/sla'

// จัดรูปแบบข้อมูล Ticket ให้หน้าเว็บ ย้ายมาจาก legacy/ticket-utils.ts โดยคงพฤติกรรมเดิม
// พฤติกรรมเดิมที่ดูเหมือนบั๊กบันทึกไว้ใน legacy/ticket-utils.test.ts (// พฤติกรรมเดิม)

// ---------- ป้ายข้อความ ----------

const STATUS_LABELS: Record<TicketStatus, string> = {
  new: 'ใหม่',
  acknowledged: 'ตอบรับแล้ว',
  in_progress: 'กำลังแก้ไข',
  en_route: 'ช่างกำลังเดินทาง',
  waiting_customer: 'รอลูกค้า',
  resolved: 'แก้ไขแล้ว'
}

const PRIORITY_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'P1 วิกฤต',
  2: 'P2 สูง',
  3: 'P3 ปานกลาง',
  4: 'P4 คำขอบริการ'
}

const TIER_LABELS: Record<ContractTier, string> = {
  premium: 'Premium',
  standard: 'Standard',
  basic: 'Basic'
}

// ใช้ Map แทนการอ่าน Object ด้วยคีย์ที่รับมา เพื่อไม่ให้คีย์อย่าง 'toString' ไปเจอค่าจาก Prototype
const statusLabels = new Map<string | null | undefined, string>(Object.entries(STATUS_LABELS))
const priorityLabels = new Map<number, string>(
  Object.entries(PRIORITY_LABELS).map(([level, label]) => [Number(level), label])
)
const tierLabels = new Map<string | null | undefined, string>(Object.entries(TIER_LABELS))

/** สถานะเป็นข้อความไทย เช่น acknowledged → ตอบรับแล้ว สถานะที่ไม่รู้จักคืนค่าเดิม */
export const statusLabel = <S extends string | null | undefined>(status: S): string | S =>
  statusLabels.get(status) ?? status

/**
 * Priority เป็นป้าย เช่น 1 → P1 วิกฤต
 * เทียบเป็นตัวเลขจึงรับ '1' ได้ ค่านอกช่วงได้ 'P' ต่อด้วยค่านั้น เช่น P5, Pundefined
 */
export const priorityLabel = (priority: number | string | null | undefined): string =>
  priorityLabels.get(Number(priority)) ?? `P${priority}`

/** ระดับสัญญาเป็นชื่อ เช่น premium → Premium ระดับที่ไม่รู้จักคืนค่าเดิม */
export const tierLabel = <T extends string | null | undefined>(tier: T): string | T =>
  tierLabels.get(tier) ?? tier

// ---------- วันที่และเวลาแบบไทย (UTC+7) ----------

export const THAI_MONTHS = [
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
] as const

/** ค่าวันที่ที่รับได้ ค่าที่เป็น falsy (รวมถึง Timestamp 0) ได้ข้อความว่าง */
export type DateInput = string | number | Date | null | undefined

const THAI_OFFSET_MS = 7 * 60 * 60 * 1000

/** เลื่อนเวลาเป็นเวลาประเทศไทย แล้วอ่านค่าด้วย getUTC* */
const toThaiClock = (date: Date) => new Date(date.getTime() + THAI_OFFSET_MS)

/** ข้อความยาว 10 ตัวอักษร (YYYY-MM-DD) ถือเป็นเที่ยงคืนเวลาประเทศไทย ค่าอื่นส่งให้ new Date ตรง ๆ */
const parseThaiDate = (value: string | number | Date) =>
  typeof value === 'string' && value.length === 10
    ? new Date(`${value}T00:00:00+07:00`)
    : new Date(value)

const pad2 = (value: number) => String(value).padStart(2, '0')

/** วันที่แบบไทย เช่น 30 ก.ย. 2569 ค่าที่ไม่ใช่วันที่ได้ 'NaN undefined NaN' */
export const formatThaiDate = (value: DateInput): string => {
  if (!value) return ''
  const thai = toThaiClock(parseThaiDate(value))
  return `${thai.getUTCDate()} ${THAI_MONTHS[thai.getUTCMonth()]} ${thai.getUTCFullYear() + 543}`
}

/**
 * เวลาแบบไทย เช่น 12:45 ตัดวินาทีทิ้ง ค่าที่ไม่ใช่วันที่ได้ 'NaN:NaN'
 * YYYY-MM-DD ถูกอ่านเป็นเที่ยงคืน UTC (ต่างจาก formatThaiDate)
 */
export const formatThaiTime = (value: DateInput): string => {
  if (!value) return ''
  const thai = toThaiClock(new Date(value))
  return `${pad2(thai.getUTCHours())}:${pad2(thai.getUTCMinutes())}`
}

// ---------- แถวของคิวงาน ----------

/** ข้อมูล Ticket ที่ใช้ประกอบแถวและคำนวณ SLA (ฟิลด์อื่นของผล Query ไม่ถูกส่งต่อ) */
export type TicketRowTicket = {
  id: number
  code: string
  title: string
  priority: number
  status: string
  /** แปลงเป็น boolean ตามค่าจริงเท็จ */
  requiresOnsite?: unknown
  reportedAt: string | null
  acknowledgedAt?: string | null
  onsiteAt?: string | null
  pausedReason?: string | null
}

/** ผล Query แบบ Join ของ ticket-service.ts (ticket, customer, contract, engineer) */
export type TicketRowInput = {
  ticket: TicketRowTicket
  customer: { id: string; name: string }
  /** null ทำให้โยน TypeError เหมือนโค้ดเดิม */
  contract: { id: string; number: string; tier: string } | null
  /** Left Join ที่ไม่มีช่างได้ null หรือ id เป็น null */
  engineer: { id: string | null; name: string | null; initials: string | null } | null
}

/** SLA ขั้นถัดไปจาก legacy/sla.ts (วันที่ 3 จะแทนที่ด้วย SLA Engine) */
export type TicketRowSla = {
  stage: string | null
  stageName: string
  state: string
  remainingMinutes: number
  usedPercent: number
  label: string
  target: string
}

/** แถวของคิวงานที่ส่งให้หน้าเว็บ */
export type TicketRow = {
  id: number
  code: string
  title: string
  priority: number
  priorityLabel: string
  status: string
  statusLabel: string
  requiresOnsite: boolean
  reportedAt: string | null
  reportedAtText: string
  customer: { id: string; name: string }
  contract: { id: string; number: string; tier: string; tierLabel: string }
  engineer: { id: string; name: string | null; initials: string | null } | null
  sla: TicketRowSla
}

const toRowEngineer = (engineer: TicketRowInput['engineer']): TicketRow['engineer'] =>
  engineer?.id ? { id: engineer.id, name: engineer.name, initials: engineer.initials } : null

/**
 * ประกอบแถวของคิวงานจากผล Query แบบ Join พร้อมป้ายภาษาไทยและ SLA ขั้นถัดไป
 * ไม่ส่ง now จะใช้เวลาปัจจุบันของเครื่อง
 */
export const toTicketRow = (row: TicketRowInput, now?: string | number | Date): TicketRow => {
  const { ticket, customer, contract, engineer } = row
  if (!contract) throw new TypeError('toTicketRow: ไม่มีข้อมูลสัญญา (row.contract)')
  const sla: TicketRowSla = calcSla(ticket, contract.tier, now)
  return {
    id: ticket.id,
    code: ticket.code,
    title: ticket.title,
    priority: ticket.priority,
    priorityLabel: priorityLabel(ticket.priority),
    status: ticket.status,
    statusLabel: statusLabel(ticket.status),
    requiresOnsite: Boolean(ticket.requiresOnsite),
    reportedAt: ticket.reportedAt,
    reportedAtText: `${formatThaiDate(ticket.reportedAt)} ${formatThaiTime(ticket.reportedAt)}`,
    customer: { id: customer.id, name: customer.name },
    contract: {
      id: contract.id,
      number: contract.number,
      tier: contract.tier,
      tierLabel: tierLabel(contract.tier)
    },
    engineer: toRowEngineer(engineer),
    sla
  }
}
