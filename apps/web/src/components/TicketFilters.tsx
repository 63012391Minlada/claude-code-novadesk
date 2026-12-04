import { ChevronDown } from 'lucide-react'
import { CONTRACT_TIERS, type ContractTier, type Customer } from '../lib/api'

export type TicketFilterValue = { customerId: string; tier: ContractTier | '' }

type TicketFiltersProps = {
  customers: Customer[]
  value: TicketFilterValue
  onChange: (value: TicketFilterValue) => void
}

type FilterSelectProps = {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}

// ตัวกรองแบบปุ่มตาม Mockup ใช้ <select> ของเบราว์เซอร์เพื่อให้ใช้คีย์บอร์ดได้ทันที
const FilterSelect = ({ label, value, options, onChange }: FilterSelectProps) => (
  <span className="relative inline-flex">
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="cursor-pointer appearance-none rounded-sm border border-line-strong bg-surface py-1 pr-7 pl-2.5 text-sm text-ink hover:bg-paper"
    >
      <option value="">{label}: ทั้งหมด</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {label}: {option.label}
        </option>
      ))}
    </select>
    <ChevronDown
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-ink-2"
    />
  </span>
)

export const TicketFilters = ({ customers, value, onChange }: TicketFiltersProps) => (
  <div className="mb-3 flex items-center gap-2">
    <FilterSelect
      label="ลูกค้า"
      value={value.customerId}
      options={customers.map((customer) => ({ value: customer.id, label: customer.name }))}
      onChange={(customerId) => onChange({ ...value, customerId })}
    />
    <FilterSelect
      label="สัญญา"
      value={value.tier}
      options={CONTRACT_TIERS}
      onChange={(tier) => onChange({ ...value, tier: tier as ContractTier | '' })}
    />
    <span className="ml-auto text-sm text-ink-2">เรียงตาม: เวลาที่เหลือของ SLA (น้อยไปมาก)</span>
  </div>
)
