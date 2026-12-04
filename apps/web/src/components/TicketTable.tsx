import type { SlaState, TicketListItem } from '../lib/api'
import { EngineerCell } from './EngineerCell'
import { SlaFuse } from './SlaFuse'
import { PriorityBars, StatusLabel, TierBadge } from './TicketBadges'

// เส้นสีด้านซ้าย 3px เฉพาะแถวที่ใกล้เกินหรือเกิน SLA
const ROW_ACCENT: Record<SlaState, string> = {
  breach: 'shadow-[inset_3px_0_0_var(--color-sla-breach)]',
  risk: 'shadow-[inset_3px_0_0_var(--color-sla-risk)]',
  ok: '',
  paused: ''
}

const COLUMNS = [
  { label: 'Ticket', width: 'w-[84px]' },
  { label: 'เรื่องและลูกค้า', width: '' },
  { label: 'สัญญา', width: 'w-[86px]' },
  { label: 'ระดับ', width: 'w-[76px]' },
  { label: 'สถานะ', width: 'w-[150px]' },
  { label: 'ช่าง', width: 'w-[150px]' },
  { label: 'SLA ขั้นถัดไป', width: 'w-[226px]' }
]

export const TicketTable = ({ items }: { items: TicketListItem[] }) => (
  <table className="w-full border-collapse text-left">
    <thead>
      <tr>
        {COLUMNS.map(({ label, width }) => (
          <th
            key={label}
            scope="col"
            className={`border-b border-line px-3 py-2 text-sm font-medium text-ink-2 ${width}`}
          >
            {label}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {items.map((ticket) => (
        <tr
          key={ticket.id}
          className={`border-b border-line last:border-b-0 hover:bg-row-hover ${ROW_ACCENT[ticket.sla.state]}`}
        >
          <td className="px-3 py-3 text-sm whitespace-nowrap text-ink-2">{ticket.code}</td>
          <td className="px-3 py-3">
            <span className="block font-medium text-ink">{ticket.title}</span>
            <span className="text-sm text-ink-2">{ticket.customer.name}</span>
          </td>
          <td className="px-3 py-3">
            <TierBadge tier={ticket.contract.tier} label={ticket.contract.tierLabel} />
          </td>
          <td className="px-3 py-3">
            <PriorityBars level={ticket.priority} />
          </td>
          <td className="px-3 py-3">
            <StatusLabel status={ticket.status} label={ticket.statusLabel} />
          </td>
          <td className="px-3 py-3">
            <EngineerCell engineer={ticket.engineer} />
          </td>
          <td className="px-3 py-3">
            <SlaFuse
              state={ticket.sla.state}
              usedPercent={ticket.sla.usedPercent}
              label={ticket.sla.label}
              target={ticket.sla.target}
            />
          </td>
        </tr>
      ))}
    </tbody>
  </table>
)
