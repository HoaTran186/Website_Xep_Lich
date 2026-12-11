# Research & Technical Decisions: Quản lý lịch hẹn & Phát hiện trùng lịch

**Feature**: `001-appointment-conflict-check` | **Date**: 2026-12-11

## Decision 1: Zero-Dependency Node.js 24 ESM Stack

- **Decision**: Sử dụng Node.js 24 (`type: "module"` trong `package.json`) cùng các module chuẩn (`node:http`, `node:test`, `node:assert/strict`, `node:crypto`, `node:fs`) mà không cài thư viện bên thứ ba.
- **Rationale**: Phù hợp tuyệt đối với Nguyên tắc V (Simplicity & Minimal Dependencies), chạy tức thì trong môi trường offline/sandbox không cần mạng, và đảm bảo kiểm thử chạy nhanh dưới 1 giây.
- **Alternatives considered**:
  - *Express + Vitest*: Phổ biến nhưng cần cài đặt hàng chục gói npm, tăng rủi ro phụ thuộc khi thử nghiệm nhanh quy trình `spec-kit`.
  - *Python + FastAPI + pytest*: Cần cài thêm `fastapi`/`uvicorn`/`pytest` vì máy chỉ có Python chuẩn, chưa sẵn virtualenv dự án.

## Decision 2: Strict ISO-8601 Timestamp Validation with Timezone Offset

- **Decision**: Kiểm tra chuỗi thời gian bằng biểu thức chính quy ISO-8601 đầy đủ yêu cầu bắt buộc thành phần ngày, giờ và múi giờ (`Z` hoặc `±HH:MM`, ví dụ `2026-12-15T09:00:00+07:00`), sau đó kiểm chứng calendar hợp lệ (chặn ngày giả như `2026-02-30`) và quy đổi về epoch milliseconds để so sánh chính xác bất kể múi giờ đầu vào.
- **Rationale**: `Date.parse()` mặc định trong JavaScript chấp nhận nhiều chuỗi mơ hồ hoặc tự cuốn ngày `2026-02-30` sang tháng 3. Kiểm tra chặt giúp đáp ứng Nguyên tắc IV và tránh lỗi biên múi giờ.
- **Alternatives considered**:
  - *Chỉ dùng `new Date(str)`*: Quá lỏng lẻo, chấp nhận định dạng không chuẩn và không nhất quán giữa các múi giờ hệ điều hành.
  - *Thư viện Luxon / Day.js*: Tốt nhưng vi phạm mục tiêu zero-dependency cho tính năng mẫu.

## Decision 3: Half-Open Interval Overlap & Next-Slot Sweep Algorithm

- **Decision**:
  - Kiểm tra trùng lịch theo khoảng nửa mở `[startMs, endMs)`: hai lịch hẹn xung đột khi và chỉ khi `newStartMs < existingEndMs && existingStartMs < newEndMs`.
  - Tìm khung giờ trống (`findNextAvailableSlot`): xác định biên ngày làm việc `[workdayStartMs, workdayEndMs)` theo `date` + `timezoneOffset` (mặc định `+07:00`, `08:00`–`17:00`), lọc các lịch `scheduled` của cùng người phụ trách giao với khoảng tìm kiếm, sắp xếp theo `startMs` tăng dần, rồi quét tuyến tính con trỏ `cursor = max(workdayStartMs, earliestStartMs)`: nếu `cursor + durationMs <= appt.startMs` thì trả về `[cursor, cursor + durationMs)`, ngược lại đẩy `cursor = max(cursor, appt.endMs)`. Sau vòng lặp kiểm tra nốt đoạn cuối đến `workdayEndMs`.
- **Rationale**: Độ phức tạp $O(N \log N)$ (thực tế dưới 1ms cho $N = 500$ lịch hẹn), xử lý tự nhiên mọi trường hợp lịch nối tiếp, lịch lồng nhau, và khung giờ quá ngắn không đủ thời lượng.
- **Alternatives considered**:
  - *Chia lưới cố định theo từng ô 15 phút*: Không tìm được khung trống ngay sau một lịch kết thúc vào phút lẻ (ví dụ `10:20`).

## Decision 4: Case-Insensitive Trimmed Assignee Normalization

- **Decision**: Chuẩn hóa `assignee` nội bộ bằng `assignee.trim().toLowerCase()` khi so sánh trùng lịch và lọc truy vấn, đồng thời lưu `assignee.trim()` để hiển thị sạch cho người dùng.
- **Rationale**: Thực hiện đúng giả định trong `spec.md` (tránh lỗi người dùng nhập `"Lan"` và `" lan "` bị coi là hai người khác nhau).
- **Alternatives considered**:
  - *So sánh phân biệt hoa thường nguyên bản*: Dễ gây đặt trùng ngoài ý muốn khi nhập liệu thủ công.

## Decision 5: In-Memory Default + Optional Local JSON File Adapter

- **Decision**: `AppointmentScheduler` vận hành trên mảng trong bộ nhớ và nhận tùy chọn callback/adapter lưu trữ (`JsonFileStore`) để tự động ghi bền khi chạy server thật nếu người dùng đặt `DATA_FILE`.
- **Rationale**: Giữ domain thuần khiết (Nguyên tắc I), test chạy độc lập hoàn toàn không chạm đĩa, nhưng vẫn có khả năng lưu dữ liệu thực tế khi mở server.
- **Alternatives considered**:
  - *SQLite*: Quá nặng so với phạm vi tính năng mẫu 001.
