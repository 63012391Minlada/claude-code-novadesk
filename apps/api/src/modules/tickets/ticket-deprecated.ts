// ฟังก์ชันเดิมจาก legacy/ticket-utils.ts ที่ไม่มีผู้เรียกใช้ใน repo แล้ว ย้ายมาโดยคงพฤติกรรมเดิม
// เก็บไว้เผื่อสคริปต์ภายนอกยังเรียกผ่าน legacy/ticket-utils.ts ห้ามใช้ในโค้ดใหม่
// พฤติกรรมเดิมที่ดูเหมือนบั๊กบันทึกไว้ใน legacy/ticket-utils.test.ts

/** ข้อมูลดิบที่ validateTicket ตรวจ title ที่เป็นตัวเลขทำให้โยน TypeError เหมือนโค้ดเดิม */
export type LegacyTicketInput = {
  title?: string | number | null
  customerId?: string | null
  contractId?: string | null
  priority?: number | string | null
}

const titleErrors = (title: LegacyTicketInput['title']): string[] => {
  if (!title) return ['ต้องระบุเรื่อง']
  if (typeof title !== 'string') throw new TypeError('validateTicket: title ต้องเป็นข้อความ')
  const errors: string[] = []
  if (title.trim() === '') errors.push('ต้องระบุเรื่อง')
  // นับความยาวก่อน trim
  if (title.length > 200) errors.push('เรื่องยาวเกิน 200 ตัวอักษร')
  return errors
}

/** เทียบเป็นตัวเลข: ไม่ตรวจว่าเป็นจำนวนเต็ม และค่าที่แปลงเป็นตัวเลขไม่ได้ (เช่น 'abc') ผ่าน */
const priorityErrors = (priority: LegacyTicketInput['priority']): string[] => {
  if (priority == null) return ['ต้องระบุระดับความสำคัญ']
  const level = Number(priority)
  return level < 1 || level > 4 ? ['ระดับความสำคัญต้องเป็น 1-4'] : []
}

/**
 * ตรวจข้อมูลแบบเดิม (ก่อนใช้ Zod) คืนรายการข้อความ Error ว่างเมื่อผ่าน
 * @deprecated ใช้ createTicketInput ใน ticket-schema.ts แทน
 */
export const validateTicket = (data: LegacyTicketInput | null | undefined): string[] => {
  if (!data) return ['ไม่มีข้อมูล']
  return [
    ...titleErrors(data.title),
    ...(data.customerId ? [] : ['ต้องระบุลูกค้า']),
    ...(data.contractId ? [] : ['ต้องระบุสัญญา']),
    ...priorityErrors(data.priority)
  ]
}

const compareCodeDesc = (a: { code: string }, b: { code: string }) =>
  a.code < b.code ? 1 : a.code > b.code ? -1 : 0

/**
 * เรียงตามรหัส Ticket จากใหม่ไปเก่าโดยเทียบเป็นข้อความ (ND-999 อยู่ก่อน ND-1000)
 * เรียงใน Array เดิมและคืน Array ตัวเดิม
 * @deprecated ใช้ ticketNumber ใน ticket-code.ts หรือ sortQueue ใน ticket-sort.ts ที่เทียบเป็นตัวเลขแทน
 */
export const sortByCodeDesc = <T extends { code: string }>(rows: T[]): T[] =>
  rows.sort(compareCodeDesc)
