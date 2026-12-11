# HTTP API Contract: Hệ thống Xếp Lịch Trực Tuần Nhân Viên

**Feature**: `002-weekly-shift-scheduler` | **Base Path**: `/api` | **Format**: `application/json; charset=utf-8`

## 1. Health Check

- `GET /api/health` → `200 OK`: `{ "status": "ok", "dbReady": true }`

## 2. Employees CRUD (US4, FR-001)

- `GET /api/employees?includeInactive=false` → `200 OK`:
  ```json
  { "employees": [ { "id": 1, "fullName": "Nghĩa", "shortName": "Nghĩa", "displayOrder": 1, "canWorkDay": true, "canWorkNight": true, "canDoDat": false, "targetDayShifts": 3, "initialNbBalance": 0, "active": true } ] }
  ```
- `POST /api/employees` → `201 Created` (body: `fullName`, optional `shortName`, `displayOrder`, `canWorkDay`, `canWorkNight`, `canDoDat`, `targetDayShifts`, `initialNbBalance`). Validation failures → `400 VALIDATION_ERROR`.
- `PATCH /api/employees/:id` → `200 OK` (partial update). Unknown id → `404 NOT_FOUND`.
- `DELETE /api/employees/:id` → `200 OK` (soft-delete `active = false` so historical weeks stay intact; `?hard=true` permanently deletes if requested). Unknown id → `404 NOT_FOUND`.

## 3. Weekly Roster Read & Metadata (US1, US2, FR-003..FR-007)

- `GET /api/weeks` → `200 OK`: `{ "weeks": ["2026-12-07", ...] }` (danh sách các tuần đã lưu).
- `GET /api/weeks/:weekStart` → `200 OK` (tự động chuẩn hóa mọi ngày hợp lệ về Thứ 2 của tuần đó hoặc lỗi `400` nếu sai định dạng):
  ```json
  {
    "weekStart": "2026-12-07",
    "dates": ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"],
    "meta": {
      "dayLabels": { "1": "SH ST", "5": "SH ST" },
      "nightShiftTarget": 2,
      "notes": ""
    },
    "employees": [ ... ],
    "dayGrid": { "<employeeId>": { "0": { "status": "WORK", "customLabel": null }, ... } },
    "nightGrid": { "<employeeId>": { "0": true, ... } },
    "evaluation": {
      "employeeSummaries": { "<employeeId>": { "dayWorked": 7, "summaryLabel": "7", "isFullWeek": true, "openingNb": 0, "earnedNb": 1, "usedNb": 0, "closingNb": 1, "nightWorked": 7, "weekendOffDays": [], "warnings": ["FULL_WEEK_OVERTIME"] } },
      "dailyDayActiveCounts": [28, 29, 28, 26, 27, 30, 29],
      "dailyNightCounts": [2, 2, 2, 2, 2, 2, 2],
      "warnings": [
        { "code": "WEEKEND_OFF", "severity": "warning", "employeeId": 19, "employeeName": "Vân", "dayIndex": 6, "message": "Vân nghỉ Chủ nhật (hạn chế nghỉ T7/CN)" }
      ],
      "stats": {
        "totalEmployees": 33,
        "fullWeekCount": 5,
        "weekendOffCount": 4,
        "nightMismatchDays": 0,
        "negativeNbCount": 0
      }
    }
  }
  ```
- `PATCH /api/weeks/:weekStart/meta` → `200 OK` (body: `dayLabels`, `nightShiftTarget`, `notes`).

## 4. Shift Cell Updates (US1, US2, FR-004)

- `PUT /api/weeks/:weekStart/cells` → `200 OK` (hỗ trợ cập nhật 1 ô hoặc hàng loạt `updates: [...]` khi kéo cọ):
  ```json
  {
    "updates": [
      { "employeeId": 12, "dayIndex": 3, "shiftType": "DAY", "status": "WORK", "customLabel": null },
      { "employeeId": 3, "dayIndex": 1, "shiftType": "NIGHT", "status": "NIGHT" }
    ]
  }
  ```
  - Với `shiftType: "DAY"`: `status` nhận `'WORK' | 'DAT' | 'OFF' | 'NB' | 'LEAVE'`.
  - Với `shiftType: "NIGHT"`: `status` nhận `'NIGHT' | 'NONE'` (`'NONE'` xóa phân công trực đêm).
  - Trả về đầy đủ payload tuần mới nhất (kèm `evaluation` vừa tính lại).

## 5. Auto-Suggest, Copy Week & Reset (US3, FR-008, FR-009)

- `POST /api/weeks/:weekStart/auto-generate` → `200 OK`:
  ```json
  {
    "preserveSpecialCells": true,
    "autoUseNb": true,
    "avoidWeekendOff": true,
    "nightShiftTarget": 2,
    "generateNightShifts": true
  }
  ```
  Trả về lịch tuần đã tự động sắp xếp kèm `evaluation` và `generationSummary`.
- `POST /api/weeks/:weekStart/copy-from` → `200 OK`:
  ```json
  { "sourceWeekStart": "2026-12-07" }
  ```
- `DELETE /api/weeks/:weekStart/shifts` → `200 OK`: xóa trắng các ô lịch trong tuần (giữ nguyên danh sách nhân viên).
- `GET /api/weeks/:weekStart/export/pdf` → `200 OK` (`Content-Type: application/pdf`, `Content-Disposition: attachment; filename="Lich_Truc_Tuan_<weekStart>.pdf"`): xuất file PDF A4 đầy đủ dấu tiếng Việt theo biểu mẫu `LỊCH TRỰC TUẦN`.
- `POST /api/weeks/:weekStart/exam-day` → `200 OK` (body: `{ "dayIndex": 1, "enabled": true, "examType": "FULL" | "COLLEGE" | "KTM", "label": "SH ST" | "SH CĐ" | "KTM" }`): bật/tắt ngày Sát hạch toàn TT (`FULL`), Sát hạch Cao Đẳng (`COLLEGE`) hoặc `KTM` (full Nhóm 1 + Nhóm 2 + Nhóm 3); tự động xếp làm full đúng phạm vi nhân sự bắt buộc và tự động xếp `Diệp/Thúy` đi làm cả ngày đó lẫn ngày trước đó (`dayIndex - 1`).
- `POST /api/weeks/:weekStart/auto-generate` accepts optional `examDayTypes: Record<string, "FULL" | "COLLEGE" | "KTM">` (or `examDays: number[]`) to mark `SH ST` / `SH CĐ` / `KTM` and schedule full staffing accordingly.

## 6. Pair Off-Day Constraints (FR-011)

- `GET /api/constraints` → `200 OK`: `{ "constraints": [ { "id": 1, "employeeAId": 19, "employeeBId": 25, "employeeAName": "Mỹ", "employeeBName": "Châu", "ruleType": "NO_SAME_DAY_OFF", "note": "", "active": true } ] }`
- `POST /api/constraints` → `201 Created`: body `{ "employeeAId": 19, "employeeBId": 25, "note": "Cùng phụ trách quầy" }`. Same employee → `400 VALIDATION_ERROR`; duplicate pair → `409 CONFLICT`.
- `PATCH /api/constraints/:id` → `200 OK`: toggle `active` or update `note`.
- `DELETE /api/constraints/:id` → `200 OK`: delete constraint permanently.
- `GET /api/weeks/:weekStart` also returns `constraints` (active pairs) and `evaluation.stats.pairConflictCount` + `PAIR_SAME_DAY_OFF` warnings and per-employee `pairConflictDays`.
- Employee payloads and `GET /api/weeks/:weekStart` also expose annual leave tracking (`FR-012`): `annualLeaveQuota` (default `13`), `initialLeaveUsed` (default `0`), per-employee `leaveYear`, `annualLeaveUsedOtherWeeks`, `annualLeaveUsedThisWeek`, `annualLeaveUsedTotal`, `annualLeaveRemaining`, `isLeaveExceeded`, `evaluation.stats.leaveExceededCount`, and `LEAVE_QUOTA_EXCEEDED` warnings.
- Employee payloads include `departmentGroup` (`GV_DAT | GV_SAN | NV_VAN_PHONG | NV_HO_TRO`) and `GET /api/weeks/:weekStart` includes `groups` metadata (`FR-013`). `PUT /api/weeks/:weekStart/cells` rejects `status = "DAT"` with `400 VALIDATION_ERROR` when the employee's `canDoDat` is `false`.
