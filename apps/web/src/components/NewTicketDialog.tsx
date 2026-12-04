import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  getJson,
  postJson,
  TICKET_CHANNELS,
  type Contract,
  type CreatedTicket,
  type CreateTicketInput,
  type Customer,
  type TicketChannel
} from '../lib/api'

const PRIORITIES = [
  { value: '1', label: 'P1 วิกฤต' },
  { value: '2', label: 'P2 สูง' },
  { value: '3', label: 'P3 ปานกลาง' },
  { value: '4', label: 'P4 คำขอบริการ' }
]

const TIER_LABEL = { premium: 'Premium', standard: 'Standard', basic: 'Basic' } as const

// วันที่แบบไทย เช่น 31 มี.ค. 2570 (th-TH ใช้ปีพุทธศักราช)
const thaiDate = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Bangkok'
})
const formatDate = (date: string) => thaiDate.format(new Date(`${date}T00:00:00+07:00`))

type FormState = {
  customerId: string
  contractId: string
  title: string
  priority: string
  channel: TicketChannel | ''
  requiresOnsite: boolean
}

const EMPTY_FORM: FormState = {
  customerId: '',
  contractId: '',
  title: '',
  priority: '',
  channel: '',
  requiresOnsite: false
}

type Field = Exclude<keyof FormState, 'requiresOnsite'>

const REQUIRED: Record<Field, string> = {
  customerId: 'เลือกลูกค้าก่อน ระบบใช้ลูกค้าและสัญญาคำนวณ SLA',
  contractId: 'เลือกสัญญาก่อน ระบบใช้สัญญาคำนวณ SLA',
  title: 'ระบุเรื่องที่ลูกค้าแจ้ง',
  priority: 'เลือกระดับความสำคัญ',
  channel: 'เลือกช่องทางที่ลูกค้าแจ้ง'
}

const FIELD_ORDER: Field[] = ['customerId', 'contractId', 'title', 'priority', 'channel']

type ContractsState =
  | { customerId: string; kind: 'ready'; items: Contract[] }
  | { customerId: string; kind: 'error'; message: string }

type NewTicketDialogProps = {
  open: boolean
  customers: Customer[]
  onClose: () => void
  onCreated: (ticket: CreatedTicket) => void
}

const controlClass =
  'w-full rounded-sm border border-line-strong bg-surface px-2.5 py-1.5 text-ink disabled:bg-paper disabled:text-ink-2 aria-invalid:border-ink'

// ฟอร์มรับแจ้งเหตุ: ต้องเลือกลูกค้าและสัญญาก่อนบันทึก เพื่อให้ระบบคำนวณ SLA ได้
export const NewTicketDialog = ({ open, customers, onClose, onCreated }: NewTicketDialogProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const idPrefix = useId()
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [missing, setMissing] = useState<Field[]>([])
  const [serverError, setServerError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [contracts, setContracts] = useState<ContractsState | null>(null)

  // เปิดปิด <dialog> ตาม open (showModal ทำให้ Esc ปิดได้และคืน Focus ให้ปุ่มที่เปิด)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  // โหลดสัญญาของลูกค้าที่เลือก
  useEffect(() => {
    if (!form.customerId) return
    const controller = new AbortController()
    const customerId = form.customerId
    getJson<{ items: Contract[] }>(
      `/api/contracts?customerId=${encodeURIComponent(customerId)}`,
      controller.signal
    )
      .then((data) => setContracts({ customerId, kind: 'ready', items: data.items }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : 'โหลดสัญญาไม่สำเร็จ'
        setContracts({ customerId, kind: 'error', message })
      })
    return () => controller.abort()
  }, [form.customerId])

  const currentContracts = contracts?.customerId === form.customerId ? contracts : null
  const contractItems = currentContracts?.kind === 'ready' ? currentContracts.items : []

  const reset = () => {
    setForm(EMPTY_FORM)
    setMissing([])
    setServerError(null)
    setSubmitting(false)
  }

  const close = () => {
    reset()
    onClose()
  }

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) =>
      // เปลี่ยนลูกค้าแล้วล้างสัญญาที่เลือกไว้ เพราะสัญญาเป็นของลูกค้ารายเดิม
      key === 'customerId'
        ? { ...current, customerId: value as string, contractId: '' }
        : { ...current, [key]: value }
    )
    setMissing((current) => current.filter((field) => field !== key))
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    const empty = FIELD_ORDER.filter((field) => form[field].trim() === '')
    setMissing(empty)
    if (empty.length > 0) {
      formRef.current?.querySelector<HTMLElement>(`[name="${empty[0]}"]`)?.focus()
      return
    }

    setSubmitting(true)
    setServerError(null)
    try {
      const input: CreateTicketInput = {
        customerId: form.customerId,
        contractId: form.contractId,
        title: form.title.trim(),
        priority: Number(form.priority) as CreateTicketInput['priority'],
        channel: form.channel as TicketChannel,
        requiresOnsite: form.requiresOnsite
      }
      const ticket = await postJson<CreatedTicket>('/api/tickets', input)
      reset()
      onCreated(ticket)
    } catch (error) {
      // แสดงข้อความจาก API โดยไม่ล้างข้อมูลที่กรอกไว้
      setServerError(error instanceof Error ? error.message : 'บันทึกไม่ได้ ลองอีกครั้ง หรือแจ้งผู้ดูแลระบบ')
      setSubmitting(false)
    }
  }

  const fieldProps = (field: Field) => {
    const invalid = missing.includes(field)
    return {
      id: `${idPrefix}-${field}`,
      name: field,
      'aria-invalid': invalid || undefined,
      'aria-describedby': invalid ? `${idPrefix}-${field}-error` : undefined
    }
  }

  const fieldError = (field: Field) =>
    missing.includes(field) ? (
      <p id={`${idPrefix}-${field}-error`} className="mt-1 text-sm font-medium text-ink">
        {REQUIRED[field]}
      </p>
    ) : null

  const fieldLabel = (field: Field, children: string) => (
    <label htmlFor={`${idPrefix}-${field}`} className="mb-1 block text-sm font-medium text-ink">
      {children}
    </label>
  )

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${idPrefix}-title`}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      className="m-auto w-[520px] max-w-[calc(100vw-2rem)] rounded-md border border-line bg-surface p-0 text-ink backdrop:bg-ink/40"
    >
      <form ref={formRef} noValidate onSubmit={onSubmit} className="grid gap-4 p-6">
        <header>
          <h2 id={`${idPrefix}-title`} className="text-xl font-semibold">
            รับแจ้งเหตุ
          </h2>
          <p className="mt-0.5 text-sm text-ink-2">
            เลือกลูกค้าและสัญญาก่อน ระบบใช้สัญญาคำนวณ SLA ของ Ticket
          </p>
        </header>

        {serverError && (
          <p
            role="alert"
            className="rounded-sm border border-line-strong bg-paper px-3 py-2 text-sm text-ink"
          >
            {serverError}
          </p>
        )}

        <div>
          {fieldLabel('customerId', 'ลูกค้า')}
          <select
            {...fieldProps('customerId')}
            value={form.customerId}
            onChange={(event) => update('customerId', event.target.value)}
            className={controlClass}
          >
            <option value="">เลือกลูกค้า</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </select>
          {fieldError('customerId')}
        </div>

        <div>
          {fieldLabel('contractId', 'สัญญา')}
          <select
            {...fieldProps('contractId')}
            value={form.contractId}
            disabled={!form.customerId}
            onChange={(event) => update('contractId', event.target.value)}
            className={controlClass}
          >
            <option value="">{form.customerId ? 'เลือกสัญญา' : 'เลือกลูกค้าก่อน'}</option>
            {contractItems.map((contract) => (
              <option key={contract.id} value={contract.id}>
                {contract.number} · {TIER_LABEL[contract.tier]} · สิ้นสุด{' '}
                {formatDate(contract.endDate)}
              </option>
            ))}
          </select>
          {currentContracts?.kind === 'error' && (
            <p role="alert" className="mt-1 text-sm text-ink">
              {currentContracts.message}
            </p>
          )}
          {fieldError('contractId')}
        </div>

        <div>
          {fieldLabel('title', 'เรื่อง')}
          <input
            {...fieldProps('title')}
            type="text"
            value={form.title}
            maxLength={200}
            onChange={(event) => update('title', event.target.value)}
            placeholder="เช่น Wi-Fi ชั้น 3 ใช้งานไม่ได้"
            className={`${controlClass} placeholder:text-ink-3`}
          />
          {fieldError('title')}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            {fieldLabel('priority', 'ระดับ')}
            <select
              {...fieldProps('priority')}
              value={form.priority}
              onChange={(event) => update('priority', event.target.value)}
              className={controlClass}
            >
              <option value="">เลือกระดับ</option>
              {PRIORITIES.map((priority) => (
                <option key={priority.value} value={priority.value}>
                  {priority.label}
                </option>
              ))}
            </select>
            {fieldError('priority')}
          </div>
          <div>
            {fieldLabel('channel', 'ช่องทางแจ้ง')}
            <select
              {...fieldProps('channel')}
              value={form.channel}
              onChange={(event) => update('channel', event.target.value as TicketChannel | '')}
              className={controlClass}
            >
              <option value="">เลือกช่องทาง</option>
              {TICKET_CHANNELS.map((channel) => (
                <option key={channel.value} value={channel.value}>
                  {channel.label}
                </option>
              ))}
            </select>
            {fieldError('channel')}
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-ink">
          <input
            type="checkbox"
            name="requiresOnsite"
            checked={form.requiresOnsite}
            onChange={(event) => update('requiresOnsite', event.target.checked)}
            className="size-4 accent-brand"
          />
          ต้องไปหน้างาน
        </label>

        <footer className="flex justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            onClick={close}
            className="rounded-sm border border-line-strong bg-surface px-3.5 py-1.5 font-medium text-ink hover:bg-paper"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-surface hover:bg-brand-hover disabled:cursor-wait disabled:opacity-70"
          >
            {submitting ? 'กำลังบันทึก...' : 'รับแจ้งเหตุ'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
