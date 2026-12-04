import { User } from 'lucide-react'

type EngineerCellProps = {
  engineer: { name: string; initials: string } | null
}

// ช่างของ Ticket: Avatar อักษรย่อ 2 ตัว ถ้ายังไม่มีช่างใช้วงเส้นประกับไอคอน user
// ยังไม่มีหน้าส่งช่าง จึงแสดงข้อความ "ยังไม่มีช่าง" แทนลิงก์ "ส่งช่าง" ใน Mockup
export const EngineerCell = ({ engineer }: EngineerCellProps) =>
  engineer ? (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden="true"
        className="inline-grid size-6.5 shrink-0 place-items-center rounded-full bg-avatar text-2xs font-semibold text-ink"
      >
        {engineer.initials}
      </span>
      {engineer.name}
    </span>
  ) : (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-ink-2">
      <span
        aria-hidden="true"
        className="inline-grid size-6.5 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-strong text-ink-3"
      >
        <User className="size-3.5" />
      </span>
      ยังไม่มีช่าง
    </span>
  )
