import { Search } from 'lucide-react'
import { useEffect, useRef } from 'react'

type TicketSearchProps = {
  value: string
  onChange: (value: string) => void
}

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

// ช่องค้นหาบนแถบด้านบน กด / เพื่อเริ่มค้นหา
// ไม่รับปุ่ม / เมื่อกำลังพิมพ์ในช่องอื่น กดร่วมกับ Ctrl/Alt/Meta หรือมี Dialog เปิดอยู่
export const TicketSearch = ({ value, onChange }: TicketSearchProps) => {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey) return
      if (isTypingTarget(event.target) || document.querySelector('dialog[open]')) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div
      role="search"
      className="flex max-w-[480px] flex-1 items-center gap-2 rounded-sm border border-line-strong bg-paper px-3 py-1.5 focus-within:ring-3 focus-within:ring-brand/35"
    >
      <Search aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="ค้นหา Ticket"
        aria-keyshortcuts="/"
        placeholder="ค้นหาเลข Ticket, เรื่อง, ลูกค้า หรือเลขสัญญา"
        maxLength={100}
        className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-3 focus-visible:ring-0"
      />
      <kbd
        aria-hidden="true"
        className="rounded-sm border border-line-strong bg-surface px-1.5 font-sans text-xs text-ink-2"
      >
        /
      </kbd>
    </div>
  )
}
