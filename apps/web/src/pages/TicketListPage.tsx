import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NewTicketDialog } from '../components/NewTicketDialog'
import { TicketFilters, type TicketFilterValue } from '../components/TicketFilters'
import { TicketSearch } from '../components/TicketSearch'
import { TicketTable } from '../components/TicketTable'
import { getJson, type CreatedTicket, type Customer, type TicketListItem } from '../lib/api'

const SEARCH_DELAY_MS = 300
const TOAST_MS = 4000

type ListResult =
  | { key: string; kind: 'ready'; items: TicketListItem[] }
  | { key: string; kind: 'error'; message: string }

const NO_FILTER: TicketFilterValue = { customerId: '', tier: '' }

// หน้าคิวงาน: ค้นหา กรองตามลูกค้าและระดับสัญญา และรับแจ้งเหตุ (AC-5, AC-6)
// รายการเรียงตามเวลาที่เหลือของ SLA ขั้นถัดไปจาก API
export const TicketListPage = () => {
  const [searchText, setSearchText] = useState('')
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<TicketFilterValue>(NO_FILTER)
  const [reloadCount, setReloadCount] = useState(0)
  const [result, setResult] = useState<ListResult | null>(null)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // หน่วงการค้นหาหลังหยุดพิมพ์
  useEffect(() => {
    const timer = setTimeout(() => setQ(searchText.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [searchText])

  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (filters.customerId) params.set('customerId', filters.customerId)
  if (filters.tier) params.set('tier', filters.tier)
  const path = `/api/tickets${params.size ? `?${params}` : ''}`
  const requestKey = `${path}#${reloadCount}`

  // โหลดรายการใหม่ทุกครั้งที่คำค้นหรือตัวกรองเปลี่ยน และยกเลิกคำขอเก่าที่ยังไม่เสร็จ
  useEffect(() => {
    const controller = new AbortController()
    getJson<{ items: TicketListItem[] }>(path, controller.signal)
      .then((data) => setResult({ key: requestKey, kind: 'ready', items: data.items }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : 'โหลดรายการ Ticket ไม่สำเร็จ'
        setResult({ key: requestKey, kind: 'error', message })
      })
    return () => controller.abort()
  }, [path, requestKey])

  useEffect(() => {
    const controller = new AbortController()
    getJson<{ items: Customer[] }>('/api/customers', controller.signal)
      .then((data) => setCustomers(data.items))
      .catch(() => {
        // ตัวกรองและฟอร์มจะไม่มีรายชื่อลูกค้า ข้อความ Error ของรายการ Ticket บอกให้ตรวจ API อยู่แล้ว
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast])

  const loading = result?.key !== requestKey
  const filtered = Boolean(q || filters.customerId || filters.tier)
  const items = result?.kind === 'ready' ? result.items : []
  const contractCount = new Set(items.map((ticket) => ticket.contract.id)).size

  const clearFilters = () => {
    setSearchText('')
    setQ('')
    setFilters(NO_FILTER)
  }

  const onCreated = (ticket: CreatedTicket) => {
    setDialogOpen(false)
    setToast(`รับแจ้งเหตุแล้ว ${ticket.code}`)
    setReloadCount((count) => count + 1)
  }

  return (
    <>
      <header className="flex items-center gap-4 border-b border-line bg-surface px-8 py-3">
        <TicketSearch value={searchText} onChange={setSearchText} />
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-surface hover:bg-brand-hover"
        >
          <Plus aria-hidden="true" className="size-4" />
          รับแจ้งเหตุ
        </button>
      </header>

      <section className="px-8 pt-6 pb-8" aria-busy={loading}>
        <div className="mb-4">
          <h1 className="text-xl font-semibold">คิวงาน</h1>
          <p className="mt-0.5 text-sm text-ink-2">
            {result?.kind === 'ready'
              ? `Ticket ที่ยังไม่ปิด ${items.length} รายการ จากลูกค้า ${contractCount} สัญญา เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป`
              : 'Ticket ที่ยังไม่ปิด เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป'}
          </p>
        </div>

        <TicketFilters customers={customers} value={filters} onChange={setFilters} />

        {result === null && <p className="text-ink-2">กำลังโหลดรายการ Ticket...</p>}

        {result?.kind === 'error' && (
          <p role="alert" className="rounded-md border border-line bg-surface px-4 py-3">
            {result.message} ตรวจว่า API ทำงานอยู่ (npm run dev) แล้วโหลดหน้านี้อีกครั้ง
          </p>
        )}

        {result?.kind === 'ready' && (
          <div className="overflow-hidden rounded-md border border-line bg-surface">
            {items.length > 0 ? (
              <TicketTable items={items} />
            ) : (
              <p className="px-4 py-8 text-center text-ink-2">
                {filtered ? (
                  <>
                    ไม่พบ Ticket ที่ตรงกับการค้นหา ลองคำค้นอื่นหรือ{' '}
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-brand hover:underline"
                    >
                      ล้างตัวกรอง
                    </button>
                  </>
                ) : (
                  'ไม่มี Ticket ที่ยังไม่ปิด กดรับแจ้งเหตุเมื่อลูกค้าแจ้งปัญหาเข้ามา'
                )}
              </p>
            )}
          </div>
        )}
      </section>

      <NewTicketDialog
        open={dialogOpen}
        customers={customers}
        onClose={() => setDialogOpen(false)}
        onCreated={onCreated}
      />

      {toast && (
        <div
          role="status"
          className="fixed right-6 bottom-6 rounded-md bg-ink px-4 py-3 text-sm text-surface"
        >
          {toast}
        </div>
      )}
    </>
  )
}
