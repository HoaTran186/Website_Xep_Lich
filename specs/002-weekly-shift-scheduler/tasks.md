---
description: "Task list for feature 002-weekly-shift-scheduler"
---

# Tasks: Hệ thống Xếp Lịch Trực Tuần Nhân Viên

**Input**: Design documents from `/specs/002-weekly-shift-scheduler/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/http-api.md`, `quickstart.md`

**Tests**: Required by Constitution Principle III (Test-First Verification). Backend unit, contract, and integration tests + React Vite production build must all pass.

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Update root `package.json` with workspace scripts (`dev:backend`, `dev:frontend`, `build`, `start`, `test`) and `.gitignore` with `backend/data/*.db*`, `frontend/dist/` in `package.json` and `.gitignore`
- [X] T002 [P] Initialize backend Node.js ESM package (`express`) in `backend/package.json`
- [X] T003 [P] Initialize React + Vite frontend package (`react`, `react-dom`, `lucide-react`, `vite`, `@vitejs/plugin-react`) and Vite proxy config in `frontend/package.json`, `frontend/vite.config.js`, and `frontend/index.html`

---

## Phase 2: Foundational (Database, Domain Helpers & Seed Data)

- [X] T004 [P] Implement structured domain error classes (`ValidationError`, `NotFoundError`, `ConflictError`) in `backend/src/domain/errors.js`
- [X] T005 [P] Implement ISO Monday week utilities (`normalizeWeekStart`, `getWeekDates`, `addWeeks`, `formatShortDate`, `validateDayIndex`) in `backend/src/domain/week-utils.js`
- [X] T006 Implement `node:sqlite` database initializer (`employees`, `weeks`, `shift_assignments` tables with foreign keys, check constraints, WAL mode) in `backend/src/db/database.js`
- [X] T007 Author idempotent PDF sample dataset (`2026-12-07`, 33 employees in `07:00–17:00` day block, 19 night-eligible employees in `17:00–06:30` block, `DAT`/`P`/`NB`/full-week `7`, `SH ST` day labels, `SL trực = 2/day`) in `backend/src/db/seed-data.js`

---

## Phase 3: User Story 1 & 2 - Weekly Grid Evaluation, Multi-Week NB Carry-Over & SQLite API (Priority: P1 & P2)

### Tests ⚠️

- [X] T008 [P] [US1] Write unit tests for shift totals, `formatSummaryLabel` (`7`, `6`, `5 + 1NB`, `3 + 3 P`), `SL trực` daily counts, and warnings (`WEEKEND_OFF`, `FULL_WEEK_OVERTIME`, `EXCESS_OFF`, `NEGATIVE_NB`, `NIGHT_COVERAGE_MISMATCH`) in `backend/tests/unit/evaluator.test.js`
- [X] T009 [P] [US2] Add multi-week NB carry-over unit tests (`openingNb` + `earnedNb` - `usedNb`, consecutive 7-day accumulation, overdrawn negative NB) in `backend/tests/unit/evaluator.test.js`

### Implementation

- [X] T010 [US1] Implement `evaluateWeek` and `formatSummaryLabel` in `backend/src/domain/evaluator.js` enforcing FR-005, FR-006, FR-007
- [X] T011 [US1] Implement SQLite `ScheduleRepository` (`listEmployees`, `createEmployee`, `updateEmployee`, `deleteEmployee`, `getWeekData`, `updateWeekMeta`, `batchUpsertCells`, `copyWeek`, `clearWeekShifts`, `computeOpeningNbBalances`) in `backend/src/db/repository.js`

---

## Phase 4: User Story 3 - Smart Weekly Auto-Scheduler (Priority: P3)

### Tests ⚠️

- [X] T012 [P] [US3] Write unit tests for `generateWeeklySchedule` verifying 0% weekend off for standard employees, balanced T2–T6 off-day spread `<= 2`, rotation away from previous week's off-day, preserving `DAT`/`P` cells, automatic `NB` allocation when `openingNb >= 1`, and balanced `SL trực = 2` night assignments in `backend/tests/unit/auto-scheduler.test.js`

### Implementation

- [X] T013 [US3] Implement `generateWeeklySchedule` in `backend/src/domain/auto-scheduler.js` enforcing FR-008
- [X] T014 [US3] Wire Express REST API routes (`GET /api/health`, `GET/POST/PATCH/DELETE /api/employees`, `GET /api/weeks`, `GET /api/weeks/:weekStart`, `PATCH /api/weeks/:weekStart/meta`, `PUT /api/weeks/:weekStart/cells`, `POST /api/weeks/:weekStart/auto-generate`, `POST /api/weeks/:weekStart/copy-from`, `DELETE /api/weeks/:weekStart/shifts`, plus static serving of `frontend/dist`) in `backend/src/app.js` and `backend/src/server.js`

---

## Phase 5: User Story 4 & Full Interactive ReactJS UI (Priority: P4 + Visual UX)

- [X] T015 [P] [US1] Implement frontend REST API client in `frontend/src/api/client.js`
- [X] T016 [P] [US1] Build top navigation bar (week switcher `Tuần trước`/`Tuần sau`/date picker, Auto-Suggest, Copy Previous Week, Reset, Print, Employee Manager) in `frontend/src/components/TopBar.jsx`
- [X] T017 [P] [US1] Build interactive paint-brush toolbar (`Bấm đổi nhanh` / `Đi làm` / `DAT` / `Nghỉ tuần` / `Nghỉ bù NB` / `Nghỉ phép P`) in `frontend/src/components/PaintToolbar.jsx`
- [X] T018 [US1] Build dual-block visual `LỊCH TRỰC TUẦN` grid (`07:00–17:00` + `17:00–06:30`, sticky columns, red T7/CN headers, editable `SH ST` day tags, drag-paint + click-cycle + context quick-menu, `Số ca` red bold `7` & `5 + 1NB`, live NB badge, `SL trực` row, editable `Ghi chú`) in `frontend/src/components/ScheduleTable.jsx`
- [X] T019 [P] [US2] Build live summary & warnings panel (KPI cards, NB carry-over table, clickable warning filters) in `frontend/src/components/SummaryPanel.jsx`
- [X] T020 [P] [US3] Build Auto-Suggest options modal (`preserveSpecialCells`, `autoUseNb`, `avoidWeekendOff`, `nightShiftTarget`, `generateNightShifts`) in `frontend/src/components/AutoScheduleModal.jsx`
- [X] T021 [P] [US4] Build Employee CRUD modal (Add/Edit/Delete/Toggle `canWorkNight`, `canDoDat`, `targetDayShifts`, `initialNbBalance`, `displayOrder`) in `frontend/src/components/EmployeeModal.jsx`
- [X] T022 [US1] Assemble root `App.jsx`, `main.jsx`, and responsive + `@media print` A4 stylesheet in `frontend/src/App.jsx`, `frontend/src/main.jsx`, and `frontend/src/styles.css`

---

## Phase 6: Contract/Integration Testing & Live Verification

- [X] T023 [P] Write REST contract tests covering all endpoints and error status codes (`200`/`201`/`400`/`404`) in `backend/tests/contract/api.test.js`
- [X] T024 [P] Write multi-week SQLite integration test (`W1` seed → `W2` NB carry-over → auto-generate → manual edit → employee CRUD → latency `< 500ms`) in `backend/tests/integration/multi-week-flow.test.js`
- [X] T025 Run full test suite (`npm test`), build React production bundle (`npm run build`), and execute live HTTP + SPA verification against running server

---

## Phase 7: Pair No-Same-Day-Off Constraints (FR-011)

- [X] T026 Add `off_day_constraints` table in `backend/src/db/database.js` and idempotent seed for `Mỹ ↔ Châu`, `Trọng Duy ↔ Hữu Hòa`, `Thanh Sơn ↔ Trọng Duy` (plus migrate `Sơn` → `Thanh Sơn` full_name) in `backend/src/db/seed-data.js`
- [X] T027 Implement `PAIR_SAME_DAY_OFF` conflict evaluation in `backend/src/domain/evaluator.js` and degree-ordered conflict-free off-day selection in `backend/src/domain/auto-scheduler.js`
- [X] T028 Add constraints CRUD methods in `backend/src/db/repository.js` and `/api/constraints` routes in `backend/src/app.js`
- [X] T029 Build `ConstraintModal.jsx`, topbar button, summary KPI & cell-level conflict highlighting in `frontend/src/`
- [X] T030 Add unit, contract, and integration tests for `PAIR_SAME_DAY_OFF` constraints, rebuild frontend, and verify live server

---

## Phase 8: Annual Leave Counter & Quota Alert (13 days/year — FR-012)

- [X] T031 Add idempotent `annual_leave_quota` (default 13) and `initial_leave_used` (default 0) columns to `employees` in `backend/src/db/database.js` and expose in `backend/src/db/repository.js`
- [X] T032 Implement calendar-year leave aggregation (`computeAnnualLeaveOtherWeeks`) in `backend/src/db/repository.js` and `LEAVE_QUOTA_EXCEEDED` evaluation in `backend/src/domain/evaluator.js`
- [X] T033 Add `Phép (năm)` column, over-quota cell/banner alerts, summary drawer tab, filter option, and `EmployeeModal` quota inputs in `frontend/src/`
- [X] T034 Add unit, contract, and multi-week integration tests for 13-day annual leave counting and over-quota alerts, rebuild frontend, and restart server

---

## Phase 9: Employee Department Groups & DAT Eligibility Enforcement (FR-013)

- [X] T035 Add `department_group` column + idempotent migration for the 4 groups (`GV_DAT`, `GV_SAN`, `NV_VAN_PHONG`, `NV_HO_TRO`) and `can_do_dat` sync in `backend/src/db/database.js` and `backend/src/db/seed-data.js`
- [X] T036 Expose `departmentGroup` & `groups` metadata in `backend/src/db/repository.js` and enforce `400 VALIDATION_ERROR` when assigning `DAT` to `canDoDat = false` employees
- [X] T037 Render 4 clearly separated group sections with per-group daily active counts, hide `DAT` from cycle/context-menu/brush for non-DAT staff, and add group selectors to `PaintToolbar`, `ConstraintModal`, and `EmployeeModal` in `frontend/src/`
- [X] T038 Add backend contract/integration tests for 4 groups & `DAT` restriction, rebuild frontend, and restart server

---

## Phase 10: Direct A4 PDF File Export (FR-014)

- [X] T039 Install `pdfkit` + `dejavu-fonts-ttf` and implement single-page A4 Vietnamese PDF generator in `backend/src/pdf/roster-pdf.js`
- [X] T040 Wire `GET /api/weeks/:weekStart/export/pdf` in `backend/src/app.js` and add dedicated **Xuất PDF** download button in `frontend/src/components/TopBar.jsx` and `frontend/src/App.jsx`
- [X] T041 Add PDF export contract test in `backend/tests/contract/api.test.js`, rebuild frontend, and restart server

---

## Phase 11: Exam Day (Sát hạch) Full-Staffing Automation (FR-015)

- [X] T042 Add `isExamDayLabel` and `getExamDaysFromLabels` helpers in `backend/src/domain/week-utils.js`, `EXAM_DAY_OFF` warning in `backend/src/domain/evaluator.js`, and exam-day full-staffing enforcement in `backend/src/domain/auto-scheduler.js`
- [X] T043 Add `setExamDay` + auto-fill on `updateWeekMeta` / `autoGenerateWeek` in `backend/src/db/repository.js` and `POST /api/weeks/:weekStart/exam-day` route in `backend/src/app.js`
- [X] T044 Add 1-click **Sát hạch** toggle in day headers (`ScheduleTable.jsx`), exam-day selector in `AutoScheduleModal.jsx`, and `EXAM_DAY_OFF` visual cues in `frontend/src/`
- [X] T045 Add unit & contract tests for Sát hạch full-staffing automation, rebuild frontend, and restart server

---

## Phase 12: Sát hạch Cao Đẳng (`SH CĐ`) Targeted Full-Staffing Rule (FR-016)

- [X] T046 Add `required_on_college_exam` column + idempotent migration for Group 2 (`GV_SAN`), CNTT (`Thanh Sơn`, `Hữu Hòa`, `Trọng Duy`, `Trúc`), and Cantin (`Mỹ`, `Uyên`) in `backend/src/db/database.js` and `backend/src/db/seed-data.js`
- [X] T047 Support `FULL` vs `COLLEGE` exam types in `backend/src/domain/week-utils.js`, `backend/src/domain/evaluator.js`, `backend/src/domain/auto-scheduler.js`, and `backend/src/db/repository.js`
- [X] T048 Add `+ SH ST` & `+ SH CĐ` header buttons (`ScheduleTable.jsx`), 3-state exam chip cycling (`AutoScheduleModal.jsx`), and `requiredOnCollegeExam` toggle (`EmployeeModal.jsx`) in `frontend/src/`
- [X] T049 Add unit & contract tests for Sát hạch Cao Đẳng (`SH CĐ`), rebuild frontend, and restart server

---

## Phase 13: KTM Full-Staffing & Diệp/Thúy Event/Prep-Day Automation (FR-017)

- [X] T050 Add `KTM` classification and unified `getEmployeeEventRequirementOnDay` helper (covering `FULL`, `COLLEGE`, `KTM`, and `Diệp/Thúy` event + day-before rules) in `backend/src/domain/week-utils.js`
- [X] T051 Integrate `KTM` and `Diệp/Thúy` prep-day rules across `backend/src/domain/evaluator.js`, `backend/src/domain/auto-scheduler.js`, and `backend/src/db/repository.js`
- [X] T052 Add `+KTM` header toggle (`ScheduleTable.jsx`), 4-state `AutoScheduleModal` day chips, and warning labels in `frontend/src/`
- [X] T053 Add unit & contract tests for `KTM` and `Diệp/Thúy` day-of + day-before scheduling, rebuild frontend, and restart server

---

## Phase 14: Default Full-Week Night Duty (`Đồng` — FR-018)

- [X] T054 Add `default_full_night` column + idempotent migration enabling it for `Đồng` in `backend/src/db/database.js` and `backend/src/db/seed-data.js`
- [X] T055 Pre-populate 7/7 night shifts on new weeks in `backend/src/db/repository.js` and lock `defaultFullNight` staff in `backend/src/domain/auto-scheduler.js`
- [X] T056 Add `defaultFullNight` checkbox & badge in `frontend/src/components/EmployeeModal.jsx` and `frontend/src/components/ScheduleTable.jsx`
- [X] T057 Add unit & contract tests for `defaultFullNight` (`Đồng`), rebuild frontend, and restart server

---

## Phase 15: Fixed Weekly Day Off (`Vân` — Chủ nhật — FR-019)

- [X] T058 Add `fixed_off_day` column + idempotent migration setting `6` (Chủ nhật) for `Vân` in `backend/src/db/database.js` and `backend/src/db/seed-data.js`
- [X] T059 Enforce `fixedOffDay` scheduling in `backend/src/domain/auto-scheduler.js`, suppress false `WEEKEND_OFF` warning on `fixedOffDay` in `backend/src/domain/evaluator.js`, and expose in `backend/src/db/repository.js`
- [X] T060 Add `fixedOffDay` dropdown & badge in `frontend/src/components/EmployeeModal.jsx` and suppress false weekend icon on `fixedOffDay` in `frontend/src/components/ScheduleTable.jsx`
- [X] T061 Add unit & contract tests for `Vân` fixed Sunday off, rebuild frontend, and restart server

---

## Phase 16: Editable Department Group Names (FR-020)

- [X] T062 Add `department_groups` table, idempotent seed, `listGroups`/`updateGroup` repository methods, and `GET/PATCH /api/groups` endpoints in `backend/src/`
- [X] T063 Wire live `groups` across `App.jsx`, `PaintToolbar.jsx`, `ConstraintModal.jsx`, `ScheduleTable.jsx` (inline rename), and `EmployeeModal.jsx` (rename tab)
- [X] T064 Add FR-020 contract tests, rebuild frontend, and restart server

---

## Phase 17: Multi-Cell Selection & Bulk Actions (FR-021)

- [X] T065 Add `SELECT` (**Chọn nhiều ô**) mode to `frontend/src/components/PaintToolbar.jsx` and wire `onNotify` in `frontend/src/App.jsx`
- [X] T066 Implement rectangular drag-select, `Ctrl/Shift` multi-select, floating bulk action bar, multi-cell context menu, and `Delete`/`Esc` shortcuts in `frontend/src/components/ScheduleTable.jsx` & `frontend/src/styles.css`
- [X] T067 Verify backend tests & production frontend build (`npm test`, `npm run build`)

---

## Phase 18: Per-Group Auto-Scheduling (Group 3 NV Văn Phòng — FR-022)

- [X] T068 Add `targetGroups` scoping, intra-group weekday load balancing, and MRV constraint ordering in `backend/src/domain/auto-scheduler.js` and `backend/src/db/repository.js`
- [X] T069 Add 1-click **✨ Tự xếp** group header button in `frontend/src/components/ScheduleTable.jsx`, group scope picker in `frontend/src/components/AutoScheduleModal.jsx`, and handler in `frontend/src/App.jsx`
- [X] T070 Add unit & contract tests for Group 3 (`NV_VAN_PHONG`) auto-scheduling, rebuild frontend, and restart server

---

## Phase 19: Week Snapshot Undo & Full JSON Backup/Restore (FR-023, FR-024)

- [X] T071 Add `week_snapshots` table, auto-snapshot hooks, `undoLastWeekAction`, `exportFullBackup`, `importFullBackup`, and REST endpoints in `backend/src/`
- [X] T072 Add **Hoàn tác**, **Sao lưu**, **Khôi phục** buttons in `TopBar.jsx` and inline toast Undo button in `App.jsx`
- [X] T073 Add FR-023 & FR-024 contract tests, rebuild frontend, and restart server

---

## Phase 20: Monthly Event Calendar Planner (FR-025)

- [X] T074 Add `monthly_events` table, auto-merge/pre-fill hooks in `repository.js`, and `GET/PUT/DELETE /api/monthly-events` endpoints in `backend/src/`
- [X] T075 Build `MonthlyEventsModal.jsx` and add `+ SH/KTM` trigger + event dots on `MiniCalendar.jsx`
- [X] T076 Add FR-025 contract test, rebuild frontend, and restart server

---

## Phase 21: Employee Leave Request Portal & Auto-Scheduler Integration (FR-026)

- [X] T077 Add `leave_requests` table, CRUD/review repository methods, Supabase backup inclusion, auto-scheduler `approvedRequestsByEmp` locking, and REST endpoints in `backend/src/`
- [X] T078 Build standalone `/xin-nghi` portal (`LeaveRequestPage.jsx`), admin review modal (`LeaveRequestsModal.jsx`), and `TopBar` badge/trigger in `frontend/src/`
- [X] T079 Add FR-026 contract test, rebuild frontend, and restart server
