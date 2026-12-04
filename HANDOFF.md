# Handoff: Day 1 รับแจ้งเหตุและค้นหา Ticket (4 ธ.ค. 2569)

## เสร็จวันนี้ (แผน: `docs/plans/day1-ticket-intake.md`)

- API: `POST /api/tickets` พร้อมตรวจสัญญา (422), `GET /api/tickets?q=&status=&tier=&customerId=` เรียงตาม SLA ที่เหลือ, แก้เลข Ticket ซ้ำ (`docs/issues/001`)
- คอลัมน์ `channel` (nullable) ผ่าน Migration `0002_purple_korvac` และรันกับฐานพัฒนาแล้วโดยไม่ลบข้อมูล
- UI หน้า `/tickets`: ช่องค้นหา (กด `/`), ตัวกรองลูกค้าและระดับสัญญา, Dialog รับแจ้งเหตุ, SLA Fuse, Avatar ช่าง, Toast
- ผลตรวจ: `npm test` 103/103, `typecheck` และ `lint` ผ่าน, ตรวจบนเบราว์เซอร์ 31/31

## ไฟล์สำคัญ

- API: `apps/api/src/modules/tickets/` (`ticket-service.ts`, `ticket-schema.ts`, `ticket-code.ts`, `ticket-sort.ts`)
- เทสต์: `ticket-intake.test.ts` (AC-1 ถึง 3), `ticket-search.test.ts` (AC-4 และ SLA ของ AC-6)
- Web: `apps/web/src/pages/TicketListPage.tsx` และ `components/` (`NewTicketDialog`, `TicketTable`, `SlaFuse`, `TicketFilters`, `TicketSearch`, `EngineerCell`)
- ภาพหน้าจอ: `.screenshots/tickets.png`

## ยังค้าง

- ยังไม่ได้ Commit หรือเปิด PR (ต้องแนบภาพหน้าจอ และให้ทีมรีวิวก่อนรวม)
- รอตัดสินใจเรื่อง `npm run db:reset`: ข้อมูลตั้งต้นเก่า เกือบทุกแถวจึงเกิน SLA ไม่เหมือน Mockup
- ยังไม่มีเทสต์ของ 409 `TICKET_CODE_CONFLICT` (เลขชนกันครบ 3 ครั้ง)
- `format:check` ไม่ผ่านที่ `AGENTS.md`, `CLAUDE.md` (เป็นมาตั้งแต่ก่อน) และไฟล์แผน
- `test.txt` และ `.claude/` ยังเป็นไฟล์ที่ Git ไม่ได้ติดตาม ต้องตัดสินใจว่าจะเก็บหรือลบ

## ข้อควรระวังพรุ่งนี้

- ฐานข้อมูลของคนอื่นที่ยังไม่มี `channel` จะได้ 500 ทุกคำขอ `/api/tickets` ต้องรัน Migration 0002 หรือ `db:reset`
- SLA ยังมาจาก `legacy/sla.ts` (Standard/Basic นับเวลาต่อเนื่อง ไม่ใช่เวลาทำการ) Day 3 จะแทนที่ แต่ต้องเข้า Plan Mode ก่อนแก้ `modules/sla/`
- ห้ามแก้ `legacy/` และ Migration เดิม รายการยังประกอบด้วย `toTicketRow` ของ legacy จึงไม่มี `channel` ในรายการ
- สำเนาไฟล์และฐานข้อมูลก่อนแก้อยู่ที่ `C:\dev\novadesk-backup\` (นอก repo)
