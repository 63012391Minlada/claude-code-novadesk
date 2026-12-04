// ตัวช่วยเรื่อง Ticket แบบเดิม (Legacy) เหลือเพียง re-export เพื่อให้ผู้เรียกใช้เดิมไม่พัง
// โค้ดจริงย้ายไปที่ src/modules/tickets/ แล้ว โค้ดใหม่ให้ import จากที่นั่นโดยตรง
// - format-ticket.ts: ป้ายข้อความ วันที่แบบไทย และแถวของคิวงาน
// - ticket-csv.ts: Export CSV (ยังมีคนใช้จากสคริปต์ภายนอก)
// - ticket-deprecated.ts: ฟังก์ชันที่ไม่มีผู้เรียกใช้แล้ว
// ห้ามเพิ่มโค้ดใหม่ในไฟล์นี้

export {
  formatThaiDate,
  formatThaiTime,
  priorityLabel,
  statusLabel,
  THAI_MONTHS,
  tierLabel,
  toTicketRow
} from '../modules/tickets/format-ticket'
export { toCsv } from '../modules/tickets/ticket-csv'
export { sortByCodeDesc, validateTicket } from '../modules/tickets/ticket-deprecated'
