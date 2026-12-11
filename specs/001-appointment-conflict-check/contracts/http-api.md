# HTTP API Contract: Quản lý lịch hẹn & Phát hiện trùng lịch

**Feature**: `001-appointment-conflict-check` | **Base Path**: `/api` | **Format**: `application/json; charset=utf-8`

## 1. Health Check

- **Endpoint**: `GET /health`
- **Response `200 OK`**:
  ```json
  { "status": "ok" }
  ```

## 2. Create Appointment (US1, FR-001..FR-004, FR-009)

- **Endpoint**: `POST /api/appointments`
- **Request Body**:
  ```json
  {
    "title": "Họp khách hàng A",
    "assignee": "Lan",
    "startTime": "2026-12-15T09:00:00+07:00",
    "endTime": "2026-12-15T10:00:00+07:00"
  }
  ```
- **Response `201 Created`**:
  ```json
  {
    "appointment": {
      "id": "apt-...",
      "title": "Họp khách hàng A",
      "assignee": "Lan",
      "startTime": "2026-12-15T09:00:00+07:00",
      "endTime": "2026-12-15T10:00:00+07:00",
      "status": "scheduled",
      "createdAt": "2026-12-11T07:00:00.000Z",
      "cancelledAt": null
    }
  }
  ```
- **Response `400 Bad Request`** (`VALIDATION_ERROR`):
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Invalid appointment input",
      "details": ["endTime must be strictly after startTime"]
    }
  }
  ```
- **Response `409 Conflict`** (`CONFLICT`):
  ```json
  {
    "error": {
      "code": "CONFLICT",
      "message": "Appointment conflicts with existing schedule for Lan",
      "conflicts": [
        {
          "id": "apt-...",
          "title": "Họp khách hàng A",
          "assignee": "Lan",
          "startTime": "2026-12-15T09:00:00+07:00",
          "endTime": "2026-12-15T10:00:00+07:00",
          "status": "scheduled"
        }
      ],
      "suggestedSlot": {
        "startTime": "2026-12-15T10:00:00+07:00",
        "endTime": "2026-12-15T11:00:00+07:00",
        "durationMinutes": 60
      }
    }
  }
  ```

## 3. List Appointments (US2, FR-005)

- **Endpoint**: `GET /api/appointments`
- **Query Parameters**:
  - `assignee` (optional, string): lọc theo người phụ trách (không phân biệt hoa thường, bỏ khoảng trắng thừa).
  - `date` (optional, `YYYY-MM-DD`): lọc các lịch hẹn giao với ngày đó theo múi giờ `timezoneOffset` (mặc định `+07:00`).
  - `timezoneOffset` (optional, `Z` hoặc `±HH:MM`, mặc định `+07:00`).
  - `includeCancelled` (optional, `"true"` | `"false"`, mặc định `"false"`).
- **Response `200 OK`**:
  ```json
  {
    "appointments": [ ... ],
    "total": 2
  }
  ```
- **Response `400 Bad Request`**: khi `date` hoặc `timezoneOffset` sai định dạng.

## 4. Cancel Appointment (US3, FR-006, FR-007)

- **Endpoint**: `POST /api/appointments/:id/cancel`
- **Response `200 OK`**:
  ```json
  {
    "appointment": {
      "id": "apt-...",
      "status": "cancelled",
      "cancelledAt": "2026-12-11T07:05:00.000Z"
    }
  }
  ```
- **Response `404 Not Found`** (`NOT_FOUND`): khi `:id` không tồn tại.
- **Response `409 Conflict`** (`INVALID_STATE`): khi lịch hẹn đã ở trạng thái `"cancelled"`.

## 5. Find Next Available Slot (US3, FR-008)

- **Endpoint**: `GET /api/slots/next-available`
- **Query Parameters**:
  - `assignee` (required, string)
  - `date` (required, `YYYY-MM-DD`)
  - `durationMinutes` (required, integer `>= 1`)
  - `earliestStart` (optional, ISO-8601 with timezone)
  - `workdayStart` (optional, `HH:MM`, default `08:00`)
  - `workdayEnd` (optional, `HH:MM`, default `17:00`)
  - `timezoneOffset` (optional, `Z` or `±HH:MM`, default `+07:00`)
- **Response `200 OK`** (khi tìm thấy hoặc không còn khung giờ):
  ```json
  {
    "available": true,
    "slot": {
      "startTime": "2026-12-15T11:30:00+07:00",
      "endTime": "2026-12-15T12:30:00+07:00",
      "durationMinutes": 60
    },
    "message": "Found next available slot"
  }
  ```
  Khi không còn khung giờ trống phù hợp:
  ```json
  {
    "available": false,
    "slot": null,
    "message": "No available slot found within workday hours"
  }
  ```
- **Response `400 Bad Request`** (`VALIDATION_ERROR`): thiếu trường bắt buộc hoặc giá trị không hợp lệ.
