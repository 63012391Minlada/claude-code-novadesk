import { ticketNumber } from './ticket-code'

/** ข้อมูลขั้นต่ำที่ใช้เรียงคิวงาน (แถวที่ได้จาก toTicketRow) */
export type QueueItem = {
  code: string
  status: string
  sla: { state: string; remainingMinutes: number }
}

// กลุ่มในคิวงาน: นับเวลาอยู่ → หยุดนับ (รอลูกค้า) → ปิดแล้ว
const group = (item: QueueItem) =>
  item.status === 'resolved' ? 2 : item.sla.state === 'paused' ? 1 : 0

const byNumber = (a: QueueItem, b: QueueItem) => ticketNumber(a.code) - ticketNumber(b.code)

/**
 * ลำดับของคิวงานตาม design.md
 * - Ticket ที่นับเวลาอยู่ เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไปน้อยไปมาก (เกินแล้วติดลบจึงอยู่บนสุด)
 * - Ticket ที่หยุดนับอยู่ถัดไป และ Ticket ที่ปิดแล้วอยู่ท้ายสุดโดยเรียงเลขใหม่ไปเก่า
 * - เวลาเท่ากันหรืออยู่กลุ่มหยุดนับ เรียงตามเลข Ticket น้อยไปมาก (เทียบเป็นตัวเลข)
 */
export const compareQueue = (a: QueueItem, b: QueueItem) => {
  const groupDiff = group(a) - group(b)
  if (groupDiff !== 0) return groupDiff
  if (group(a) === 2) return byNumber(b, a)
  if (group(a) === 0) {
    const remainingDiff = a.sla.remainingMinutes - b.sla.remainingMinutes
    if (remainingDiff !== 0) return remainingDiff
  }
  return byNumber(a, b)
}

export const sortQueue = <T extends QueueItem>(items: T[]) => [...items].sort(compareQueue)
