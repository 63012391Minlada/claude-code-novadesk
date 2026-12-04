import type { CSSProperties } from 'react'
import type { SlaState } from '../lib/api'

type SlaFuseProps = {
  state: SlaState
  usedPercent: number
  /** ชื่อขั้นและเวลา เช่น "ถึงหน้างาน เหลือ 25 นาที" */
  label: string
  /** ระยะ SLA ของขั้นนั้น หรือเหตุผลที่หยุดนับ */
  target: string
}

// SLA Fuse: แถบสัดส่วนเวลาที่ใช้ไปของ SLA ขั้นถัดไป พร้อมข้อความเสมอ (ดู design.md หัวข้อ 4)
export const SlaFuse = ({ state, usedPercent, label, target }: SlaFuseProps) => (
  <div className="fuse" data-state={state} style={{ '--used': usedPercent } as CSSProperties}>
    <div className="fuse-track">
      <div className="fuse-fill" />
    </div>
    <div className="fuse-label">
      <strong>{label}</strong>
      <span>{target}</span>
    </div>
  </div>
)
