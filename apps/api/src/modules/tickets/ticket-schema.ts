import { z } from 'zod'
import { CONTRACT_TIERS, TICKET_CHANNELS, TICKET_STATUSES } from '../../db/schema'

/** ค่าว่างหรือมีแต่ช่องว่างใน Query string ถือว่าไม่ได้ส่ง */
const blankAsUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

const listOf = (values: readonly string[]) =>
  `${values.slice(0, -1).join(', ')} หรือ ${values.at(-1)}`

export const listTicketsQuery = z.object({
  q: z.preprocess(
    blankAsUndefined,
    z.string().trim().max(100, 'คำค้นยาวเกิน 100 ตัวอักษร ลองใช้คำที่สั้นลง').optional()
  ),
  status: z.preprocess(
    blankAsUndefined,
    z.enum(TICKET_STATUSES, { error: `สถานะต้องเป็น ${listOf(TICKET_STATUSES)}` }).optional()
  ),
  tier: z.preprocess(
    blankAsUndefined,
    z.enum(CONTRACT_TIERS, { error: `ระดับสัญญาต้องเป็น ${listOf(CONTRACT_TIERS)}` }).optional()
  ),
  customerId: z.preprocess(blankAsUndefined, z.string().optional())
})

export type ListTicketsQuery = z.infer<typeof listTicketsQuery>

export const ticketCodeParam = z.object({
  code: z.string().regex(/^ND-\d+$/, 'เลข Ticket ต้องอยู่ในรูปแบบ ND-1234')
})

const PRIORITY_MESSAGE = 'ระดับความสำคัญต้องเป็นเลขจำนวนเต็ม 1-4'
const TITLE_REQUIRED = 'ต้องระบุเรื่อง'

// ข้อความ Error ระบุทั้งกรณีไม่ส่งค่า ส่งผิดชนิด และค่าไม่อยู่ในช่วง เพื่อให้หน้าจอแสดงต่อได้ทันที
export const createTicketInput = z.object(
  {
    customerId: z.string({ error: 'ต้องเลือกลูกค้า' }).min(1, 'ต้องเลือกลูกค้า'),
    contractId: z.string({ error: 'ต้องเลือกสัญญา' }).min(1, 'ต้องเลือกสัญญา'),
    siteId: z.string({ error: 'รหัสหน้างานต้องเป็นข้อความ' }).min(1).optional(),
    title: z
      .string({ error: TITLE_REQUIRED })
      .trim()
      .min(1, TITLE_REQUIRED)
      .max(200, 'เรื่องยาวเกิน 200 ตัวอักษร'),
    description: z
      .string({ error: 'รายละเอียดต้องเป็นข้อความ' })
      .max(5000, 'รายละเอียดยาวเกิน 5000 ตัวอักษร')
      .optional(),
    priority: z
      .number({ error: PRIORITY_MESSAGE })
      .int(PRIORITY_MESSAGE)
      .min(1, PRIORITY_MESSAGE)
      .max(4, PRIORITY_MESSAGE),
    channel: z.enum(TICKET_CHANNELS, { error: `ช่องทางแจ้งต้องเป็น ${listOf(TICKET_CHANNELS)}` }),
    requiresOnsite: z.boolean({ error: 'ค่าต้องไปหน้างานต้องเป็น true หรือ false' }).default(false)
  },
  { error: 'ข้อมูลการแจ้งเหตุต้องเป็น JSON Object' }
)

export type CreateTicketInput = z.infer<typeof createTicketInput>
