# Data Model: Quản lý lịch hẹn & Phát hiện trùng lịch

**Feature**: `001-appointment-conflict-check` | **Date**: 2026-12-11

## Entities

### 1. Appointment

Đại diện cho một lịch hẹn đã được tạo trong hệ thống.

| Field | Type | Required | Constraints & Validation Rules |
|---|---|---|---|
| `id` | `string` | Yes (system-generated) | Định danh duy nhất không rỗng (UUID v4 hoặc tiền tố `apt-` + chuỗi duy nhất). |
| `title` | `string` | Yes | Chuỗi không rỗng sau khi `trim()`; độ dài từ `1` đến `200` ký tự. |
| `assignee` | `string` | Yes | Chuỗi không rỗng sau khi `trim()`; độ dài từ `1` đến `100` ký tự. So sánh trùng lịch/lọc theo khóa chuẩn hóa `trim().toLowerCase()`. |
| `startTime` | `string` (ISO-8601) | Yes | Chuỗi ISO-8601 hợp lệ có bắt buộc múi giờ (`Z` hoặc `±HH:MM`), ngày lịch tồn tại thật (không chấp nhận `2026-02-30`). |
| `endTime` | `string` (ISO-8601) | Yes | Chuỗi ISO-8601 hợp lệ có bắt buộc múi giờ và phải thỏa `parseMs(endTime) > parseMs(startTime)`. |
| `status` | `enum` | Yes | Một trong hai giá trị: `"scheduled"` (mặc định khi tạo mới) hoặc `"cancelled"`. |
| `createdAt` | `string` (ISO-8601) | Yes (system-generated) | Thời điểm tạo bản ghi dạng ISO-8601 UTC (`...Z`). |
| `cancelledAt` | `string \| null` | No | `null` khi đang `"scheduled"`; chứa timestamp ISO-8601 UTC khi đã `"cancelled"`. |

**State Transitions**:

```text
[new] --create()--> scheduled --cancel()--> cancelled
```

- Không cho phép chuyển từ `cancelled` sang `cancelled` lần nữa (trả về `INVALID_STATE`).
- Chỉ các `Appointment` có `status === "scheduled"` mới tham gia kiểm tra trùng lịch và chặn khung giờ trống.

### 2. TimeSlot

Đại diện cho một khoảng thời gian nửa mở `[startTime, endTime)`.

| Field | Type | Required | Constraints & Validation Rules |
|---|---|---|---|
| `startTime` | `string` (ISO-8601) | Yes | Timestamp bắt đầu kèm múi giờ. |
| `endTime` | `string` (ISO-8601) | Yes | Timestamp kết thúc kèm múi giờ, `endTime > startTime`. |
| `durationMinutes` | `integer` | Yes | Số nguyên dương `> 0`, bằng `(endMs - startMs) / 60000`. |

### 3. NextSlotQuery

Tham số đầu vào để gợi ý khung giờ trống gần nhất (FR-008).

| Field | Type | Required | Constraints & Validation Rules |
|---|---|---|---|
| `assignee` | `string` | Yes | Chuỗi không rỗng sau `trim()`. |
| `date` | `string` (`YYYY-MM-DD`) | Yes | Ngày hợp lệ theo lịch dương `YYYY-MM-DD`. |
| `durationMinutes` | `integer` | Yes | Số nguyên dương `>= 1` và `<= 1440`. |
| `earliestStart` | `string` (ISO-8601) | No | Nếu truyền vào, phải là ISO-8601 hợp lệ có múi giờ; khoảng tìm kiếm bắt đầu từ `max(workdayStart, earliestStart)`. |
| `workdayStart` | `string` (`HH:MM`) | No | Mặc định `"08:00"`. |
| `workdayEnd` | `string` (`HH:MM`) | No | Mặc định `"17:00"`; phải lớn hơn `workdayStart`. |
| `timezoneOffset` | `string` (`Z` or `±HH:MM`) | No | Mặc định `"+07:00"`. |

### 4. ConflictDetail & DomainError

Cấu trúc lỗi chuẩn hóa trả ra cho tầng gọi và HTTP API.

| Error Code | HTTP Status | Meaning | Extra Payload |
|---|---|---|---|
| `VALIDATION_ERROR` | `400` | Dữ liệu đầu vào thiếu, sai định dạng ngày giờ, `endTime <= startTime`, hoặc `durationMinutes <= 0`. | `details: string[]` |
| `NOT_FOUND` | `404` | Không tìm thấy `Appointment` theo `id`. | `appointmentId: string` |
| `CONFLICT` | `409` | Khung giờ đặt mới giao cắt với ít nhất một lịch hẹn `"scheduled"` của cùng `assignee`. | `conflicts: Appointment[]`, `suggestedSlot: TimeSlot \| null` |
| `INVALID_STATE` | `409` | Hủy một lịch hẹn đã ở trạng thái `"cancelled"`. | `appointmentId: string`, `currentStatus: "cancelled"` |
