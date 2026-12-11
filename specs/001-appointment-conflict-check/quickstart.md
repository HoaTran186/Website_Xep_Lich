# Quickstart Validation Guide: Quản lý lịch hẹn & Phát hiện trùng lịch

**Feature**: `001-appointment-conflict-check` | **Spec**: [spec.md](./spec.md) | **API Contract**: [http-api.md](./contracts/http-api.md)

## Prerequisites

- Node.js `>= 20.0.0` (đã xác minh trên `v24.22.1`)
- Không cần cài đặt gói npm ngoài (`npm install` không bắt buộc).

## 1. Run Full Automated Test Suite

Chạy toàn bộ unit, contract và integration tests:

```powershell
npm test
```

Hoặc chạy trực tiếp bằng Node:

```powershell
node --test tests/unit/*.test.js tests/contract/*.test.js tests/integration/*.test.js
```

**Expected Outcome**:
- Tất cả test case đạt 100% (exit code `0`).
- Bao phủ toàn bộ US1 (tạo lịch & chặn trùng), US2 (liệt kê & lọc theo thứ tự), US3 (hủy lịch & gợi ý khung giờ trống), mọi edge case và kiểm tra hiệu năng 500 lịch hẹn < 1 giây.

## 2. Run the Minimal Web App & Verify Live API

Khởi động máy chủ web cục bộ (mặc định cổng `3000`, có thể đổi qua biến môi trường `PORT`):

```powershell
node src/server/index.js
```

Mở trình duyệt tại `http://localhost:3000` hoặc kiểm thử nhanh các endpoint theo [contracts/http-api.md](./contracts/http-api.md):

1. `GET /health` → trả về `200` với `{"status":"ok"}`.
2. `POST /api/appointments` cho `"Lan"` khung `09:00–10:00` → trả về `201`.
3. `POST /api/appointments` cho `"Lan"` khung `09:30–10:30` → trả về `409` kèm `conflicts` và `suggestedSlot` (`10:00–11:00`).
4. `POST /api/appointments` cho `"Lan"` khung `10:00–11:00` → trả về `201` (tiếp giáp không trùng).
5. `GET /api/appointments?assignee=Lan&date=2026-12-15` → trả về danh sách sắp xếp theo `startTime` tăng dần.
6. `POST /api/appointments/<id>/cancel` → trả về `200` với `status: "cancelled"`, sau đó đặt lại khung `09:00–10:00` thành công (`201`).
7. `GET /api/slots/next-available?assignee=Lan&date=2026-12-15&durationMinutes=60` → trả về khung giờ trống gần nhất trong `08:00–17:00`.
