import { and, sql } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { tickets } from '../../db/schema'

const PREFIX = 'ND-'

/** เลขลำดับของ Ticket เช่น ND-2044 → 2044 */
export const ticketNumber = (code: string) => Number(code.slice(PREFIX.length))

/**
 * หาเลข Ticket ถัดไปจากเลขที่มากที่สุดในระบบ เช่น ND-2044 → ND-2045
 * เทียบเป็นตัวเลข ไม่ใช่ข้อความ (ข้อความจะเห็น ND-999 มากกว่า ND-1000) และข้ามเลขที่ไม่ตรงรูปแบบ ND-<ตัวเลข>
 */
export const nextTicketCode = async (db: Db) => {
  const number = sql`substr(${tickets.code}, ${PREFIX.length + 1})`
  const [row] = await db
    .select({ last: sql<number | null>`max(cast(${number} as integer))` })
    .from(tickets)
    .where(and(sql`${tickets.code} glob 'ND-[0-9]*'`, sql`${number} not glob '*[^0-9]*'`))
  return `${PREFIX}${(row?.last ?? 0) + 1}`
}
