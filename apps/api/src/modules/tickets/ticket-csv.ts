// Export รายการ Ticket เป็น CSV ย้ายมาจาก legacy/ticket-utils.ts โดยคงพฤติกรรมเดิม
// (ยังมีสคริปต์รายงานภายนอกใช้อยู่ ตามที่ระบุไว้ในโค้ดเดิม)
//
// ข้อจำกัดที่ยังคงไว้ (ดู legacy/ticket-utils.test.ts):
// - ใส่เครื่องหมายคำพูดเฉพาะ title ชื่อลูกค้าที่มีจุลภาคจึงทำให้คอลัมน์เลื่อน
// - ไม่ป้องกันสูตร Spreadsheet (CSV Injection) และขึ้นบรรทัดด้วย \n

/** ข้อมูลที่ต้องใช้ต่อแถว (แถวจาก toTicketRow ใช้ได้) */
export type CsvTicketRow = {
  code: string
  title: string | null | undefined
  customer: { name: string }
  contract: { number: string; tier: string }
  priority: number | string
  status: string
  sla: { label: string }
}

const CSV_HEADER = 'code,title,customer,contract,tier,priority,status,sla\n'

/** ใส่เครื่องหมายคำพูดรอบ title และ escape " เป็น "" (ค่าว่างกลายเป็นคำว่า undefined หรือ null) */
const quoteTitle = (title: CsvTicketRow['title']) => `"${`${title}`.replace(/"/g, '""')}"`

const toCsvLine = (row: CsvTicketRow) =>
  `${row.code},${quoteTitle(row.title)},${row.customer.name},${row.contract.number},${row.contract.tier},${row.priority},${row.status},${row.sla.label}\n`

/** รายการ Ticket เป็นข้อความ CSV พร้อมหัวตาราง */
export const toCsv = (rows: readonly CsvTicketRow[]): string =>
  CSV_HEADER + rows.map(toCsvLine).join('')
