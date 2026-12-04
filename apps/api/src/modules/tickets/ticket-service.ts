import { and, asc, eq, ne, or, sql } from 'drizzle-orm'
import type { Db } from '../../db/client'
import {
  contracts,
  customers,
  engineers,
  sites,
  ticketEvents,
  tickets,
  type NewTicket
} from '../../db/schema'
import { conflict, notFound, unprocessable } from '../../lib/errors'
import { calcSla } from '../../legacy/sla'
import { formatThaiDate, toTicketRow } from '../../legacy/ticket-utils'
import { isContractActive, toThaiDateString } from '../contracts/contract-service'
import { nextTicketCode } from './ticket-code'
import type { CreateTicketInput, ListTicketsQuery } from './ticket-schema'
import { sortQueue } from './ticket-sort'

const ticketRows = (db: Db) =>
  db
    .select({ ticket: tickets, customer: customers, contract: contracts, engineer: engineers })
    .from(tickets)
    .innerJoin(customers, eq(tickets.customerId, customers.id))
    .innerJoin(contracts, eq(tickets.contractId, contracts.id))
    .leftJoin(engineers, eq(tickets.engineerId, engineers.id))

// คอลัมน์ที่ค้นด้วย q ได้: เลข Ticket, เรื่อง, ชื่อลูกค้า, เลขสัญญา
const SEARCHABLE_COLUMNS = [tickets.code, tickets.title, customers.name, contracts.number]

/** ข้อความมีคำค้นอยู่ ไม่สนตัวพิมพ์เล็กใหญ่ ใช้ instr แทน LIKE เพื่อให้ % และ _ เป็นตัวอักษรธรรมดา */
const containsText = (q: string) =>
  or(...SEARCHABLE_COLUMNS.map((column) => sql`instr(lower(${column}), lower(${q})) > 0`))

/**
 * คิวงาน (AC-4) ค้นและกรองใน SQL แล้วเรียงตาม SLA ขั้นถัดไป (ดู ticket-sort.ts)
 * ไม่ระบุ status จะได้เฉพาะ Ticket ที่ยังไม่ปิด ยังใช้ legacy/ticket-utils ประกอบแถวและ legacy/sla คำนวณ SLA
 */
export const listTickets = async (db: Db, now: Date, filter: Partial<ListTicketsQuery> = {}) => {
  const rows = await ticketRows(db).where(
    and(
      filter.status ? eq(tickets.status, filter.status) : ne(tickets.status, 'resolved'),
      filter.tier ? eq(contracts.tier, filter.tier) : undefined,
      filter.customerId ? eq(tickets.customerId, filter.customerId) : undefined,
      filter.q ? containsText(filter.q) : undefined
    )
  )
  return sortQueue(rows.map((row) => toTicketRow(row, now)))
}

/**
 * ตรวจว่ารับแจ้งเหตุด้วยลูกค้า สัญญา และหน้างานนี้ได้ (AC-2) ถ้าไม่ได้โยน 422 พร้อมสิ่งที่ต้องทำต่อ
 * วันที่ของสัญญาเทียบตามเวลาประเทศไทย
 */
const assertIntakeAllowed = async (db: Db, input: CreateTicketInput, now: Date) => {
  const [customer] = await db.select().from(customers).where(eq(customers.id, input.customerId))
  if (!customer) {
    throw unprocessable(
      'CUSTOMER_NOT_FOUND',
      `บันทึกไม่ได้ ไม่พบลูกค้ารหัส ${input.customerId} เลือกลูกค้าจากรายการอีกครั้ง`
    )
  }

  const [contract] = await db.select().from(contracts).where(eq(contracts.id, input.contractId))
  if (!contract) {
    throw unprocessable(
      'CONTRACT_NOT_FOUND',
      `บันทึกไม่ได้ ไม่พบสัญญารหัส ${input.contractId} เลือกสัญญาจากรายการของลูกค้าอีกครั้ง`
    )
  }
  if (contract.customerId !== customer.id) {
    throw unprocessable(
      'CONTRACT_CUSTOMER_MISMATCH',
      `บันทึกไม่ได้ สัญญา ${contract.number} ไม่ใช่สัญญาของ ${customer.name} เลือกสัญญาของลูกค้ารายนี้`
    )
  }

  const today = toThaiDateString(now)
  if (!isContractActive(contract, today)) {
    if (today < contract.startDate) {
      throw unprocessable(
        'CONTRACT_NOT_STARTED',
        `บันทึกไม่ได้ สัญญา ${contract.number} เริ่มใช้งานวันที่ ${formatThaiDate(contract.startDate)} เลือกสัญญาที่ใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า`
      )
    }
    throw unprocessable(
      'CONTRACT_EXPIRED',
      `บันทึกไม่ได้ สัญญา ${contract.number} สิ้นสุดแล้วเมื่อ ${formatThaiDate(contract.endDate)} เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า`
    )
  }

  if (input.siteId) {
    const [site] = await db.select().from(sites).where(eq(sites.id, input.siteId))
    if (!site) {
      throw unprocessable(
        'SITE_NOT_FOUND',
        `บันทึกไม่ได้ ไม่พบหน้างานรหัส ${input.siteId} เลือกหน้างานจากรายการของลูกค้าอีกครั้ง`
      )
    }
    if (site.customerId !== customer.id) {
      throw unprocessable(
        'SITE_CUSTOMER_MISMATCH',
        `บันทึกไม่ได้ หน้างาน ${site.name} ไม่ใช่ของ ${customer.name} เลือกหน้างานของลูกค้ารายนี้`
      )
    }
  }

  return { customer, contract }
}

const MAX_CODE_ATTEMPTS = 3

/** Error จาก SQLite เมื่อเลข Ticket ซ้ำ (Drizzle อาจห่อ Error เดิมไว้ใน cause) */
const isDuplicateCodeError = (error: unknown) => {
  for (let current: unknown = error; current instanceof Error; current = current.cause) {
    if (current.message.includes('UNIQUE constraint failed: tickets.code')) return true
  }
  return false
}

/**
 * ออกเลขแล้วบันทึก ถ้าเลขชนเพราะมีการรับแจ้งเหตุพร้อมกัน ให้ออกเลขใหม่ ลองไม่เกิน MAX_CODE_ATTEMPTS ครั้ง
 * (ฐานข้อมูลใช้ Connection เดียวร่วมกันทุกคำขอ จึงพึ่ง Transaction กันเลขชนไม่ได้)
 */
const insertWithNextCode = async (db: Db, values: Omit<NewTicket, 'code'>) => {
  for (let attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt++) {
    const code = await nextTicketCode(db)
    try {
      const [ticket] = await db
        .insert(tickets)
        .values({ ...values, code })
        .returning()
      if (!ticket) throw new Error('บันทึก Ticket ไม่สำเร็จ')
      return ticket
    } catch (error) {
      if (!isDuplicateCodeError(error)) throw error
    }
  }
  throw conflict('TICKET_CODE_CONFLICT', 'บันทึกไม่ได้ เพราะมีการรับแจ้งเหตุพร้อมกันหลายรายการ กดบันทึกอีกครั้ง')
}

/**
 * สร้าง Ticket ใหม่พร้อมบันทึกเหตุการณ์ "รับแจ้งเหตุ"
 *
 * ขั้นตอน
 * 1. ตรวจลูกค้า สัญญา และหน้างาน (ก่อนออกเลข)
 * 2. ออกเลข Ticket ถัดไปแล้วบันทึกสถานะ new พร้อมเวลารับแจ้ง
 * 3. บันทึกเหตุการณ์ของระบบใน ticket_events
 */
export const createTicket = async (db: Db, input: CreateTicketInput, now: Date) => {
  const { contract } = await assertIntakeAllowed(db, input, now)
  const reportedAt = now.toISOString()

  const ticket = await insertWithNextCode(db, {
    customerId: input.customerId,
    contractId: input.contractId,
    siteId: input.siteId ?? null,
    title: input.title,
    description: input.description ?? '',
    priority: input.priority,
    requiresOnsite: input.requiresOnsite,
    channel: input.channel,
    status: 'new',
    reportedAt
  })

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    kind: 'system',
    author: 'ระบบ',
    body: `รับแจ้งเหตุ ${ticket.code}`,
    createdAt: reportedAt
  })

  return { ...ticket, contract }
}

/** รายละเอียด Ticket พร้อมลูกค้า สัญญา หน้างาน ช่าง SLA และประวัติ */
export const getTicketByCode = async (db: Db, code: string, now: Date) => {
  const [row] = await ticketRows(db).where(eq(tickets.code, code))
  if (!row) throw notFound(`ไม่พบ Ticket ${code} ตรวจเลข Ticket อีกครั้ง`)

  const [site] = row.ticket.siteId
    ? await db.select().from(sites).where(eq(sites.id, row.ticket.siteId))
    : []
  const events = await db
    .select()
    .from(ticketEvents)
    .where(eq(ticketEvents.ticketId, row.ticket.id))
    .orderBy(asc(ticketEvents.createdAt), asc(ticketEvents.id))

  return {
    ...row.ticket,
    customer: row.customer,
    contract: row.contract,
    site: site ?? null,
    engineer: row.engineer,
    sla: calcSla(row.ticket, row.contract.tier, now),
    events
  }
}
