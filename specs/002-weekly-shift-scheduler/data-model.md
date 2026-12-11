# Data Model: Hệ thống Xếp Lịch Trực Tuần Nhân Viên

**Feature**: `002-weekly-shift-scheduler` | **Date**: 2026-12-11 | **Engine**: SQLite (`node:sqlite`)

## Relational Schema

### 1. Table `employees`

| Column | SQLite Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Mã nhân viên duy nhất |
| `full_name` | `TEXT` | `NOT NULL`, `1..100` chars trimmed | Tên đầy đủ hiển thị cột `GV/ NV` (vd: `Thiên Hòa`, `T Anh 97`, `Diệp/Thúy`) |
| `short_name` | `TEXT` | `NOT NULL`, `1..40` chars trimmed | Tên hiển thị trong ô lịch khi làm việc (vd: `Hòa`, `T Anh`) |
| `display_order` | `INTEGER` | `NOT NULL DEFAULT 100` | Thứ tự hiển thị trên bảng lịch |
| `department_group` | `TEXT` | `NOT NULL DEFAULT 'NV_VAN_PHONG'` | Nhóm bộ phận: `'GV_DAT' \| 'GV_SAN' \| 'NV_VAN_PHONG' \| 'NV_HO_TRO'` |
| `can_work_day` | `INTEGER` | `NOT NULL DEFAULT 1` (`0\|1`) | Có xuất hiện ở khối Ca ngày `07:00–17:00` |
| `can_work_night` | `INTEGER` | `NOT NULL DEFAULT 0` (`0\|1`) | Có xuất hiện ở khối Ca trực đêm `17:00–06:30` |
| `can_do_dat` | `INTEGER` | `NOT NULL DEFAULT 0` (`0\|1`) | Có thường trực/phân công nhiệm vụ `DAT` |
| `target_day_shifts` | `INTEGER` | `NOT NULL DEFAULT 6` (`0..7`) | Số ca ngày chuẩn/tuần (`6` = nghỉ 1 ngày/tuần; `3` = bán thời gian; `7` = full tuần) |
| `initial_nb_balance` | `INTEGER` | `NOT NULL DEFAULT 0` | Số dư Nghỉ bù (NB) tồn trước tuần đầu tiên |
| `annual_leave_quota` | `INTEGER` | `NOT NULL DEFAULT 13` (`0..60`) | Hạn mức ngày nghỉ phép có lương (`P`) mỗi năm (mặc định `13`) |
| `initial_leave_used` | `INTEGER` | `NOT NULL DEFAULT 0` (`0..60`) | Số ngày phép đã sử dụng trong năm trước khi đưa vào hệ thống |
| `required_on_college_exam` | `INTEGER` | `NOT NULL DEFAULT 0` (`0\|1`) | Bắt buộc đi làm full ngày Sát hạch Cao Đẳng (`SH CĐ`) — mặc định bật cho Nhóm 2 sân + CNTT (`Thanh Sơn`, `Hữu Hòa`, `Trọng Duy`, `Trúc`) + Cantin (`Mỹ`, `Uyên`) |
| `default_full_night` | `INTEGER` | `NOT NULL DEFAULT 0` (`0\|1`) | Mặc định trực đêm full tuần 7/7 đêm (mặc định bật cho `Đồng`) |
| `fixed_off_day` | `INTEGER` | `NULL` (`0..6`) | Ngày nghỉ cố định trong tuần (`0`=T2 .. `6`=CN; mặc định `6` cho `Vân`, `NULL` = linh hoạt T2–T6) |
| `active` | `INTEGER` | `NOT NULL DEFAULT 1` (`0\|1`) | `1` đang làm việc, `0` đã ẩn/ngừng hoạt động |
| `created_at` | `TEXT` | `NOT NULL` (ISO UTC) | Thời điểm tạo |

### 2. Table `weeks`

| Column | SQLite Type | Constraints | Description |
|---|---|---|---|
| `week_start` | `TEXT` | `PRIMARY KEY` (`YYYY-MM-DD`, must be Monday) | Ngày Thứ 2 đầu tuần (vd: `2026-12-07`) |
| `day_labels_json` | `TEXT` | `NOT NULL DEFAULT '{}'` | JSON map chỉ số ngày `"0".."6"` → nhãn phụ (vd: `{"1":"SH ST","5":"SH ST"}`) |
| `night_shift_target` | `INTEGER` | `NOT NULL DEFAULT 2` (`0..20`) | Mục tiêu `SL trực` đêm mỗi ngày |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | Ghi chú cuối bảng lịch tuần |
| `updated_at` | `TEXT` | `NOT NULL` (ISO UTC) | Thời điểm cập nhật cuối |

### 3. Table `shift_assignments`

| Column | SQLite Type | Constraints | Description |
|---|---|---|---|
| `week_start` | `TEXT` | `NOT NULL`, `FK -> weeks(week_start) ON DELETE CASCADE` | Tuần làm việc |
| `employee_id` | `INTEGER` | `NOT NULL`, `FK -> employees(id) ON DELETE CASCADE` | Mã nhân viên |
| `day_index` | `INTEGER` | `NOT NULL`, `CHECK (day_index BETWEEN 0 AND 6)` | `0`=Thứ 2, `1`=Thứ 3, ..., `5`=Thứ 7, `6`=CN |
| `shift_type` | `TEXT` | `NOT NULL`, `CHECK (shift_type IN ('DAY','NIGHT'))` | Khối ca (`DAY` = 07:00–17:00, `NIGHT` = 17:00–06:30) |
| `status` | `TEXT` | `NOT NULL` | Với `DAY`: `'WORK' \| 'DAT' \| 'OFF' \| 'NB' \| 'LEAVE'`; với `NIGHT`: `'NIGHT'` |
| `custom_label` | `TEXT` | `NULL` | Nhãn tùy biến trên ô (vd: `Diệp` thay vì `Diệp/ Thúy`) |
| **PRIMARY KEY** | | `(week_start, employee_id, day_index, shift_type)` | Đảm bảo 1 NV chỉ có tối đa 1 trạng thái cho mỗi ngày/ca |

### 4. Table `off_day_constraints`

| Column | SQLite Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Mã ràng buộc |
| `employee_a_id` | `INTEGER` | `NOT NULL`, `FK -> employees(id) ON DELETE CASCADE` | Nhân viên thứ nhất (luôn chuẩn hóa `employee_a_id < employee_b_id`) |
| `employee_b_id` | `INTEGER` | `NOT NULL`, `FK -> employees(id) ON DELETE CASCADE` | Nhân viên thứ hai (`CHECK (employee_a_id < employee_b_id)`) |
| `rule_type` | `TEXT` | `NOT NULL DEFAULT 'NO_SAME_DAY_OFF'` | Loại ràng buộc không nghỉ chung ngày |
| `note` | `TEXT` | `NOT NULL DEFAULT ''` | Ghi chú lý do ràng buộc |
| `active` | `INTEGER` | `NOT NULL DEFAULT 1` (`0\|1`) | Bật / tạm tắt ràng buộc |
| `created_at` | `TEXT` | `NOT NULL` (ISO UTC) | Thời điểm tạo |
| **UNIQUE** | | `(employee_a_id, employee_b_id, rule_type)` | Chống tạo trùng cặp |

### 5. Table `department_groups`

| Column | SQLite Type | Constraints | Description |
|---|---|---|---|
| `code` | `TEXT` | `PRIMARY KEY` (`GV_DAT`, `GV_SAN`, `NV_VAN_PHONG`, `NV_HO_TRO`) | Mã định danh bất biến cho từng nhóm nghiệp vụ |
| `label` | `TEXT` | `NOT NULL`, `1..100` chars | Tên đầy đủ của nhóm (có thể chỉnh sửa trên hệ thống) |
| `short_label` | `TEXT` | `NOT NULL`, `1..60` chars | Tên hiển thị trên tiêu đề nhóm bảng lịch, bộ lọc, nhãn thẻ |
| `description` | `TEXT` | `NOT NULL DEFAULT ''` | Mô tả / ghi chú nhóm |
| `allows_dat` | `INTEGER` | `NOT NULL DEFAULT 0` (`0\|1`) | Nhóm có cho phép lựa chọn `DAT` hay không |
| `display_order` | `INTEGER` | `NOT NULL DEFAULT 1` | Thứ tự nhóm (`1..4`) |
| `updated_at` | `TEXT` | `NOT NULL` (ISO UTC) | Thời điểm cập nhật cuối |

## Computed View Models

### EmployeeWeekSummary

```json
{
  "employeeId": 2,
  "dayWorked": 7,
  "workCount": 7,
  "datCount": 0,
  "offCount": 0,
  "nbCount": 0,
  "leaveCount": 0,
  "nightWorked": 7,
  "summaryLabel": "7",
  "isFullWeek": true,
  "openingNb": 0,
  "earnedNb": 1,
  "usedNb": 0,
  "closingNb": 1,
  "weekendOffDays": [],
  "warnings": ["FULL_WEEK_OVERTIME"]
}
```

### Summary Label Rules (`formatSummaryLabel`)

1. `dayWorked = workCount + datCount` (tổng ca đi làm).
2. Nếu `nbCount === 0 && leaveCount === 0` → trả về `String(dayWorked)` (vd: `"6"`, `"7"`, `"3"`).
3. Nếu có `nbCount > 0` và/hoặc `leaveCount > 0` → ghép phần mở rộng:
   - `nbCount > 0` → `+ ${nbCount}NB` (vd: `5 + 1NB`)
   - `leaveCount > 0` → `+ ${leaveCount} P` (vd: `3 + 3 P`)
   - Kết quả ví dụ: `"5 + 1NB"`, `"3 + 3 P"`, `"4 + 1NB + 1 P"`.
