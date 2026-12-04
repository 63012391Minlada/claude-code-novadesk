// ชนิดข้อมูลและตัวช่วยเรียก NovaDesk API (Vite ส่งต่อ /api ไปที่พอร์ต 3000)

export type ContractTier = 'premium' | 'standard' | 'basic'
export type TicketStatus =
  'new' | 'acknowledged' | 'in_progress' | 'en_route' | 'waiting_customer' | 'resolved'
export type SlaState = 'ok' | 'risk' | 'breach' | 'paused'
export type TicketChannel = 'phone' | 'email' | 'line' | 'portal'

export const CONTRACT_TIERS: { value: ContractTier; label: string }[] = [
  { value: 'premium', label: 'Premium' },
  { value: 'standard', label: 'Standard' },
  { value: 'basic', label: 'Basic' }
]

export const TICKET_CHANNELS: { value: TicketChannel; label: string }[] = [
  { value: 'phone', label: 'โทรศัพท์' },
  { value: 'email', label: 'อีเมล' },
  { value: 'line', label: 'LINE' },
  { value: 'portal', label: 'Portal' }
]

export type TicketListItem = {
  id: number
  code: string
  title: string
  priority: 1 | 2 | 3 | 4
  status: TicketStatus
  statusLabel: string
  requiresOnsite: boolean
  customer: { id: string; name: string }
  contract: { id: string; number: string; tier: ContractTier; tierLabel: string }
  engineer: { id: string; name: string; initials: string } | null
  sla: { state: SlaState; label: string; target: string; usedPercent: number }
}

export type Customer = { id: string; name: string }

export type Contract = {
  id: string
  number: string
  customerId: string
  tier: ContractTier
  startDate: string
  endDate: string
}

export type CreateTicketInput = {
  customerId: string
  contractId: string
  title: string
  priority: 1 | 2 | 3 | 4
  channel: TicketChannel
  requiresOnsite: boolean
}

export type CreatedTicket = { id: number; code: string }

type ApiError = { error: { code: string; message: string } }

const toError = async (res: Response, path: string) => {
  const body = (await res.json().catch(() => null)) as ApiError | null
  return new Error(body?.error.message ?? `เรียก ${path} ไม่สำเร็จ (${res.status})`)
}

export const getJson = async <T>(path: string, signal?: AbortSignal): Promise<T> => {
  const res = await fetch(path, { signal })
  if (!res.ok) throw await toError(res, path)
  return (await res.json()) as T
}

export const postJson = async <T>(path: string, body: unknown): Promise<T> => {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw await toError(res, path)
  return (await res.json()) as T
}
