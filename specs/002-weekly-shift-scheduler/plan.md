# Implementation Plan: Hệ thống Xếp Lịch Trực Tuần Nhân Viên

**Branch**: `002-weekly-shift-scheduler` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-weekly-shift-scheduler/spec.md`

## Summary

Xây dựng ứng dụng web hoàn chỉnh bằng **Node.js (Express + built-in `node:sqlite`)** và **ReactJS (Vite)** mô phỏng và nâng cấp biểu mẫu **LỊCH TRỰC TUẦN** thực tế: quản lý 2 khối ca (`07:00–17:00` và `17:00–06:30`), 5 trạng thái ca ngày (`WORK`, `DAT`, `OFF`, `NB`, `LEAVE`), tự động tính `Số ca` & `SL trực`, tích lũy và khấu trừ quỹ **Nghỉ bù (NB)** xuyên suốt giữa các tuần khi làm full `7/7` ngày, cảnh báo hạn chế nghỉ Thứ 7/CN, bộ **Tự động đề xuất lịch tuần** công bằng, CRUD quản lý nhân viên, và giao diện tương tác trực quan (bấm đổi nhanh / tô cọ kéo chuột / in A4).

## Technical Context

**Language/Version**: JavaScript (ES Modules) — Backend Node.js `v24.22.1` (`>=22.5` cho `node:sqlite`), Frontend React `19` + Vite `6`

**Primary Dependencies**:
- Backend: `express` (REST API + phục vụ SPA production), `node:sqlite` (SQLite tích hợp sẵn trong Node.js, không cần biên dịch C++)
- Frontend: `react`, `react-dom`, `lucide-react`, `vite`, `@vitejs/plugin-react`

**Storage**: SQLite cục bộ tại `backend/data/schedule.db` (tự tạo bảng và nạp dữ liệu mẫu từ biểu mẫu PDF `2026-12-07` một cách idempotent khi khởi chạy lần đầu; chế độ test dùng `:memory:` hoặc file tạm)

**Testing**: `node --test` + `node:assert/strict` cho unit tests (domain rules, NB carry-over, auto-scheduler), contract tests (HTTP REST API), integration tests (E2E multi-week flow trên SQLite), cộng thêm `vite build` kiểm chứng bản build React

**Target Platform**: Web application chạy cục bộ đa nền tảng (Windows/macOS/Linux), trình duyệt desktop hiện đại + hỗ trợ in A4

**Project Type**: web-application (`backend/` Node.js API + `frontend/` ReactJS SPA)

**Performance Goals**: Tải cả tuần lịch (33 NV × 7 ngày × 2 ca), cập nhật ô lịch hoặc chạy tự động đề xuất hoàn tất dưới `500ms` (SC-003)

**Constraints**: Lưu trữ SQLite cục bộ không cần DB server ngoài; bảo toàn tính nhất quán quỹ NB xuyên tuần; cảnh báo mềm không khóa cứng ngoại lệ chỉnh tay của quản lý

**Scale/Scope**: 30–100 nhân viên/tuần, hàng trăm tuần lịch sử, 2 khối ca/tuần

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Pre-Phase 0 | Post-Phase 1 | Evidence / Alignment |
|---|---|---|---|
| **I. Domain-First Core** | PASS | PASS | Toàn bộ tính `Số ca`, quỹ `NB` xuyên tuần, cảnh báo và thuật toán tự động xếp lịch nằm trong `backend/src/domain/` tách biệt hoàn toàn khỏi Express và SQLite I/O. |
| **II. Weekly Shift, Rest & Comp-Off Integrity** | PASS | PASS | Quy tắc `7` ca → `+1 NB`, khấu trừ `NB` tuần sau, cảnh báo `WEEKEND_OFF` (T7/CN) và đếm `SL trực` được định nghĩa rõ và kiểm chứng tự động. |
| **III. Test-First Verification** | PASS | PASS | Bộ test `backend/tests/unit/`, `contract/`, `integration/` + `vite build` bao phủ toàn bộ FR-001..FR-010 và SC-001..SC-004. |
| **IV. Clear Contracts & Error Semantics** | PASS | PASS | REST API JSON chuẩn hóa trong `contracts/http-api.md` với mã lỗi cấu trúc (`VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`). |
| **V. Pragmatic Minimal Stack** | PASS | PASS | Node.js + `node:sqlite` + Express + React/Vite, cài đặt gọn nhẹ, không yêu cầu cài DB server ngoài. |

**Gate Result**: PASS (0 vi phạm).

## Project Structure

### Documentation (this feature)

```text
specs/002-weekly-shift-scheduler/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── http-api.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
package.json                       # Root workspace scripts (dev, build, start, test)
backend/
├── package.json
├── src/
│   ├── domain/
│   │   ├── errors.js              # Structured DomainError classes
│   │   ├── week-utils.js          # ISO Monday week arithmetic & validation
│   │   ├── evaluator.js           # Shift totals, summary label, NB balance & warnings
│   │   └── auto-scheduler.js      # Smart weekly auto-suggestion (Mon-Fri off, NB, night balance)
│   ├── db/
│   │   ├── database.js            # node:sqlite connection, schema DDL, WAL mode
│   │   ├── seed-data.js           # ~33 GV/NV + sample week 2026-12-07 matching PDF
│   │   └── repository.js          # CRUD & transactional queries for employees/weeks/shifts
│   ├── app.js                     # Express app, REST routes, error handler, static SPA serving
│   └── server.js                  # Entrypoint (PORT default 4000, DB_PATH default backend/data/schedule.db)
└── tests/
    ├── unit/
    │   ├── evaluator.test.js      # Shift summaries, multi-week NB carry-over, warnings
    │   └── auto-scheduler.test.js # Zero weekend off, balanced T2-T6, NB auto-apply, night SL trực
    ├── contract/
    │   └── api.test.js            # REST contract tests for employees, weeks, shifts, auto-generate
    └── integration/
        └── multi-week-flow.test.js # Full SQLite E2E: W1 full-week -> W2 NB redemption -> auto-suggest -> CRUD
frontend/
├── package.json
├── index.html
├── vite.config.js
└── src/
    ├── main.jsx
    ├── App.jsx                    # Top-level state, week navigation, paint mode, modals
    ├── styles.css                 # Clean visual roster styling + @media print A4 layout
    ├── api/
    │   └── client.js              # Typed fetch wrapper for /api/*
    └── components/
        ├── TopBar.jsx             # Week switcher, auto-suggest, copy week, print, employee manager buttons
        ├── PaintToolbar.jsx       # Interactive status brush (Click-cycle / Làm / DAT / Nghỉ / NB / Phép P)
        ├── ScheduleTable.jsx      # Dual-block visual grid (07:00-17:00 & 17:00-06:30 + SL trực + Ghi chú)
        ├── SummaryPanel.jsx       # Live KPI cards, NB balance overview & clickable warnings
        ├── AutoScheduleModal.jsx  # Auto-suggest options & preview/confirm
        └── EmployeeModal.jsx      # Add/Edit/Delete/Toggle night & DAT & target shifts & initial NB
```

**Structure Decision**: Bố cục **Web application (`backend/` + `frontend/`)** tách biệt rõ mã nguồn Node.js và ReactJS, cho phép phát triển song song với Vite HMR (`npm run dev`) hoặc phục vụ gọn qua một máy chủ duy nhất (`npm run build && npm start`) tại cổng `4000`.

## Complexity Tracking

Không có vi phạm Hiến pháp dự án (Constitution Check đạt 5/5 nguyên tắc).
