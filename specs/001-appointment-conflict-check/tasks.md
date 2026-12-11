---
description: "Task list for feature 001-appointment-conflict-check"
---

# Tasks: Quản lý lịch hẹn & Phát hiện trùng lịch

**Input**: Design documents from `/specs/001-appointment-conflict-check/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/http-api.md`, `quickstart.md`

**Tests**: Required by Constitution Principle III (Test-First Verification). Write failing tests before implementing each capability and verify Red → Green.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`)
- Exact file paths included in every task description

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize zero-dependency Node.js 24 ESM project layout and package scripts

- [X] T001 Create project `package.json` with `"type": "module"`, Node `>=20.0.0` engine constraint, `"start"` (`node src/server/index.js`), and `"test"` (`node --test tests/unit/*.test.js tests/contract/*.test.js tests/integration/*.test.js`) scripts in `package.json`
- [X] T002 [P] Create `.gitignore` covering Node.js artifacts (`node_modules/`, `*.log`, `.env*`, local `data/*.json`, universal editor temp files) in `.gitignore`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core domain errors, strict ISO-8601 time helpers, optional JSON storage adapter, and HTTP server shell needed by all user stories

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T003 [P] Write unit tests for strict ISO-8601 + timezone validation, calendar validity (rejecting `2026-02-30`), half-open interval overlap (`aStart < bEnd && bStart < aEnd`), and workday/date boundary calculation in `tests/unit/time.test.js`
- [X] T004 [P] Implement structured domain error classes (`ValidationError` -> `VALIDATION_ERROR`/400, `ConflictError` -> `CONFLICT`/409 with `conflicts` and `suggestedSlot`, `NotFoundError` -> `NOT_FOUND`/404, `InvalidStateError` -> `INVALID_STATE`/409) in `src/domain/errors.js`
- [X] T005 Implement strict ISO-8601 + timezone (`Z` or `±HH:MM`) parser, `intervalsOverlap`, `normalizeAssignee` (`trim().toLowerCase()`), date/workday bounds resolver, and timezone formatter in `src/domain/time.js` (make T003 pass)
- [X] T006 [P] Implement optional local JSON file persistence adapter (`load()`/`save()`) in `src/storage/json-store.js`
- [X] T007 Implement HTTP server factory (`createApp`) with JSON body parser, `GET /health` endpoint, static serving for `public/index.html`, and structured domain error-to-HTTP mapper in `src/server/app.js`
- [X] T008 Create runnable server entrypoint reading `PORT` (default `3000`) and optional `DATA_FILE` env vars in `src/server/index.js`

**Checkpoint**: Foundation ready — `tests/unit/time.test.js` passes and user story implementation can begin

---

## Phase 3: User Story 1 - Đặt lịch hẹn mới với kiểm tra trùng lịch tự động (Priority: P1) 🎯 MVP

**Goal**: Cho phép tạo lịch hẹn với kiểm tra dữ liệu chặt chẽ (FR-001, FR-002), phát hiện xung đột nửa mở `[start, end)` cùng người phụ trách (FR-003), cho phép tiếp giáp hoặc khác người phụ trách (FR-004), và trả về gợi ý khung giờ trống khi bị trùng (FR-009).

**Independent Test**: Chạy `node --test tests/unit/scheduler.test.js tests/contract/http-api.test.js` cho các case US1: tạo lịch hợp lệ (`201`), tạo lịch nối tiếp sát biên (`201`), khác người phụ trách (`201`), trùng lịch một phần hoặc bao trùm (`409` kèm `conflicts`), và dữ liệu sai `endTime <= startTime`/trống `title` (`400`).

### Tests for User Story 1 ⚠️

> **NOTE: Write these tests FIRST and verify they FAIL before implementing US1 code**

- [X] T009 [P] [US1] Write unit tests for `createAppointment` covering FR-001..FR-004, FR-009, case-insensitive trimmed `assignee`, `title` length `1..200`, `assignee` length `1..100`, invalid dates, `endTime <= startTime`, adjacent intervals, encompassing overlap, and different assignees in `tests/unit/scheduler.test.js`
- [X] T010 [P] [US1] Write HTTP contract tests for `GET /health` (`200`) and `POST /api/appointments` (`201`, `400 VALIDATION_ERROR`, `409 CONFLICT` with `conflicts` and `suggestedSlot`) in `tests/contract/http-api.test.js`

### Implementation for User Story 1

- [X] T011 [US1] Implement `AppointmentScheduler.createAppointment` in `src/domain/scheduler.js` enforcing constraints verbatim from `data-model.md` (`title` trimmed non-empty `1..200` chars, `assignee` trimmed non-empty `1..100` chars, valid ISO-8601 with timezone `startTime`/`endTime` where `endMs > startMs`, `status: "scheduled"`, `cancelledAt: null`, half-open overlap check against active appointments of normalized assignee, and attaching conflict `suggestedSlot`)
- [X] T012 [US1] Wire `POST /api/appointments` handler in `src/server/app.js` matching `contracts/http-api.md`

**Checkpoint**: User Story 1 (MVP) fully functional and verified independently

---

## Phase 4: User Story 2 - Xem danh sách lịch hẹn theo người phụ trách và ngày (Priority: P2)

**Goal**: Cho phép liệt kê lịch hẹn theo thứ tự `startTime` tăng dần (tie-break theo `endTime` và thứ tự tạo), hỗ trợ lọc tùy chọn theo `assignee`, `date` (`YYYY-MM-DD`) và `includeCancelled` mặc định `false` (FR-005).

**Independent Test**: Tạo nhiều lịch hẹn không theo thứ tự cho nhiều người/ngày và một lịch đã hủy, gọi `listAppointments` và `GET /api/appointments` với các tổ hợp lọc để xác nhận thứ tự tăng dần và lọc đúng.

### Tests for User Story 2 ⚠️

- [X] T013 [P] [US2] Add unit tests for `listAppointments` covering chronological sorting, `assignee` case-insensitive filtering, `date` overlap filtering, invalid `date`/`timezoneOffset` rejection, and `includeCancelled` default `false` vs `true` in `tests/unit/scheduler.test.js`
- [X] T014 [P] [US2] Add HTTP contract tests for `GET /api/appointments` query parameters (`assignee`, `date`, `timezoneOffset`, `includeCancelled`) and `400 VALIDATION_ERROR` on malformed `date` in `tests/contract/http-api.test.js`

### Implementation for User Story 2

- [X] T015 [US2] Implement `AppointmentScheduler.listAppointments` in `src/domain/scheduler.js` with deterministic ascending sort (`startMs`, `endMs`, creation sequence) and optional `assignee`, `date`, `timezoneOffset`, `includeCancelled` filters
- [X] T016 [US2] Wire `GET /api/appointments` handler in `src/server/app.js` matching `contracts/http-api.md`

**Checkpoint**: User Stories 1 and 2 work independently and together

---

## Phase 5: User Story 3 - Hủy lịch hẹn và gợi ý khung giờ trống gần nhất (Priority: P3)

**Goal**: Cho phép hủy lịch hẹn đang hoạt động để giải phóng khung giờ (FR-006), từ chối hủy mã không tồn tại hoặc đã hủy trước đó (FR-007), và gợi ý khung giờ trống gần nhất trong giờ làm việc cho thời lượng yêu cầu (FR-008, FR-009).

**Independent Test**: Hủy một lịch hẹn, xác nhận trạng thái `cancelled`, đặt lại đúng khung giờ thành công, xác nhận hủy lần 2 trả về `INVALID_STATE` (`409`), hủy mã giả trả về `NOT_FOUND` (`404`), và xác nhận `findNextAvailableSlot` bỏ qua khoảng trống quá ngắn hoặc báo hết chỗ khi ngày kín lịch.

### Tests for User Story 3 ⚠️

- [X] T017 [P] [US3] Add unit tests for `cancelAppointment` (FR-006, FR-007: `scheduled` -> `cancelled`, re-booking freed slot, `NOT_FOUND`, `INVALID_STATE`) and `findNextAvailableSlot` (FR-008: gap too small skipped, custom `earliestStart` / `workdayStart` / `workdayEnd`, full-day returns `null`, `durationMinutes` must be integer `1..1440`) in `tests/unit/scheduler.test.js`
- [X] T018 [P] [US3] Add HTTP contract tests for `POST /api/appointments/:id/cancel` (`200`, `404 NOT_FOUND`, `409 INVALID_STATE`) and `GET /api/slots/next-available` (`200` available/unavailable, `400 VALIDATION_ERROR`) in `tests/contract/http-api.test.js`

### Implementation for User Story 3

- [X] T019 [US3] Implement `AppointmentScheduler.cancelAppointment` and `AppointmentScheduler.findNextAvailableSlot` in `src/domain/scheduler.js` enforcing `durationMinutes` integer `1..1440`, `workdayEnd > workdayStart`, default `08:00`–`17:00` (`+07:00`), and wiring conflict suggestion (FR-009)
- [X] T020 [US3] Wire `POST /api/appointments/:id/cancel` and `GET /api/slots/next-available` handlers in `src/server/app.js` matching `contracts/http-api.md`

**Checkpoint**: All three user stories are independently functional and verified

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Minimal interactive web UI, end-to-end integration + performance tests (SC-001..SC-004), and quickstart validation

- [X] T021 [P] Create minimal scheduling web UI consuming `/api/appointments` and `/api/slots/next-available` (create form with conflict warning & one-click apply suggested slot, assignee/date filter list, cancel action) in `public/index.html`
- [X] T022 [P] Write end-to-end integration tests covering full User Stories 1–3 journeys, persistence round-trip via `JsonFileStore`, and SC-003 latency check (`< 1000ms` per operation with `>= 500` appointments) in `tests/integration/scheduling-flow.test.js`
- [X] T023 Run full automated test suite (`npm test`) and execute live HTTP smoke checks from `specs/001-appointment-conflict-check/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — starts immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 (`package.json` ESM setup) — blocks all User Stories.
- **Phase 3 (US1 - P1 MVP)**: Depends on Phase 2.
- **Phase 4 (US2 - P2)**: Depends on Phase 2 (and shares `src/domain/scheduler.js` & `src/server/app.js` sequentially with US1).
- **Phase 5 (US3 - P3)**: Depends on Phase 2 (and integrates `findNextAvailableSlot` into US1 conflict suggestions).
- **Phase 6 (Polish)**: Depends on Phases 3–5.

### Parallel Opportunities

- Phase 1: `T001` and `T002` can run in parallel.
- Phase 2: `T003`, `T004`, and `T006` touch independent files and can run in parallel before `T005`, `T007`, `T008`.
- Within each User Story: unit test task and HTTP contract test task (`[P]`) can be written in parallel before modifying `src/domain/scheduler.js` and `src/server/app.js`.
- Phase 6: `T021` (`public/index.html`) and `T022` (`tests/integration/scheduling-flow.test.js`) can run in parallel before `T023`.

### Implementation Strategy

1. **MVP First**: Complete Setup (Phase 1) + Foundational (Phase 2) + US1 (Phase 3) and validate conflict detection independently.
2. **Incremental Delivery**: Add US2 (filtered sorted listing), then US3 (cancellation & next-slot suggestion), verifying tests after each phase.
3. **Final Verification**: Add minimal web UI + integration/performance suite (Phase 6) and validate against `quickstart.md`.
