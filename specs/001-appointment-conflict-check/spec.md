# Feature Specification: Quản lý lịch hẹn & Phát hiện trùng lịch

**Feature Branch**: `001-appointment-conflict-check`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "Xây dựng tính năng mẫu cho Website Xếp Lịch: cho phép tạo lịch hẹn với kiểm tra trùng lịch tự động theo người phụ trách, xem danh sách lịch hẹn theo người phụ trách và ngày, hủy lịch hẹn để giải phóng khung giờ, và gợi ý khung giờ trống gần nhất khi xảy ra xung đột."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Đặt lịch hẹn mới với kiểm tra trùng lịch tự động (Priority: P1)

Người điều phối tạo một lịch hẹn mới gồm tiêu đề, người phụ trách, thời gian bắt đầu và thời gian kết thúc. Hệ thống tự động kiểm tra xem khung giờ đó có trùng với bất kỳ lịch hẹn đang hoạt động nào của cùng người phụ trách hay không; nếu hợp lệ thì lưu lịch hẹn, nếu trùng thì từ chối và chỉ rõ lịch hẹn đang bị xung đột.

**Why this priority**: Ngăn chặn đặt trùng lịch là giá trị cốt lõi quan trọng nhất của một hệ thống xếp lịch. Chỉ cần hoàn thiện câu chuyện này đã tạo ra sản phẩm tối thiểu (MVP) hữu ích.

**Independent Test**: Có thể kiểm thử độc lập bằng cách tạo lịch hẹn hợp lệ, tạo lịch hẹn nối tiếp sát khung giờ (được chấp nhận), và cố tạo lịch hẹn giao cắt khung giờ cho cùng người phụ trách (bị từ chối kèm thông tin lịch trùng).

**Acceptance Scenarios**:

1. **Given** người phụ trách "Lan" chưa có lịch hẹn nào trong khung 09:00–10:00 ngày 2026-12-15, **When** người dùng đặt lịch "Họp khách hàng A" cho "Lan" từ 09:00 đến 10:00, **Then** lịch hẹn được tạo với trạng thái hoạt động và mã định danh duy nhất.
2. **Given** "Lan" đã có lịch hẹn hoạt động từ 09:00 đến 10:00 ngày 2026-12-15, **When** người dùng đặt thêm lịch cho "Lan" từ 09:30 đến 10:30 cùng ngày, **Then** hệ thống từ chối tạo lịch và trả về chi tiết lịch hẹn đang bị trùng (mã, tiêu đề, khung giờ).
3. **Given** "Lan" đã có lịch hẹn hoạt động từ 09:00 đến 10:00 ngày 2026-12-15, **When** người dùng đặt lịch cho "Lan" từ 10:00 đến 11:00 cùng ngày, **Then** hệ thống chấp nhận vì hai khung giờ chỉ tiếp giáp, không giao cắt.
4. **Given** "Lan" đã có lịch hẹn hoạt động từ 09:00 đến 10:00 ngày 2026-12-15, **When** người dùng đặt lịch cho người phụ trách khác ("Minh") trong cùng khung 09:00–10:00, **Then** hệ thống chấp nhận vì khác người phụ trách.

---

### User Story 2 - Xem danh sách lịch hẹn theo người phụ trách và ngày (Priority: P2)

Người điều phối tra cứu toàn bộ lịch hẹn hiện có, có thể lọc theo người phụ trách, ngày cụ thể hoặc chọn có hiển thị lịch đã hủy hay không. Kết quả luôn được sắp xếp theo thứ tự thời gian bắt đầu tăng dần.

**Why this priority**: Người dùng cần nhìn thấy bức tranh lịch trình theo ngày/người phụ trách để chủ động sắp xếp trước khi đặt thêm lịch.

**Independent Test**: Có thể kiểm thử độc lập bằng cách tạo nhiều lịch hẹn ở các khung giờ không theo thứ tự cho nhiều người phụ trách/ngày khác nhau, sau đó truy vấn có và không có bộ lọc để xác nhận thứ tự và tập kết quả chính xác.

**Acceptance Scenarios**:

1. **Given** có 3 lịch hẹn cho "Lan" trong ngày 2026-12-15 được tạo theo thứ tự 14:00, 08:30, 10:00, **When** người dùng xem lịch của "Lan" ngày 2026-12-15, **Then** danh sách trả về đúng 3 lịch theo thứ tự 08:30, 10:00, 14:00.
2. **Given** hệ thống có lịch hẹn của cả "Lan" và "Minh" trong hai ngày 2026-12-15 và 2026-12-16, **When** người dùng lọc theo người phụ trách "Lan" và ngày 2026-12-15, **Then** chỉ các lịch hẹn của "Lan" giao với ngày 2026-12-15 được hiển thị.
3. **Given** "Lan" có 1 lịch hẹn đang hoạt động và 1 lịch hẹn đã hủy, **When** người dùng xem lịch mặc định (không chọn hiện lịch đã hủy), **Then** chỉ lịch đang hoạt động được hiển thị.

---

### User Story 3 - Hủy lịch hẹn và gợi ý khung giờ trống gần nhất (Priority: P3)

Người điều phối có thể hủy một lịch hẹn hiện có để giải phóng khung giờ cho lịch hẹn khác. Ngoài ra, khi cần sắp xếp nhanh hoặc khi bị trùng lịch, người dùng có thể yêu cầu hệ thống gợi ý khung giờ trống gần nhất trong ngày làm việc phù hợp với thời lượng mong muốn.

**Why this priority**: Hoàn thiện vòng đời quản lý lịch và giảm thao tác dò tìm thủ công khi gặp xung đột lịch hẹn.

**Independent Test**: Có thể kiểm thử độc lập bằng cách hủy một lịch hẹn rồi đặt lại đúng khung giờ đó thành công, và gọi chức năng tìm khung giờ trống với lịch đã có nhiều đoạn bận để xác nhận gợi ý đúng khoảng trống đầu tiên đủ thời lượng.

**Acceptance Scenarios**:

1. **Given** "Lan" có lịch hẹn đang hoạt động từ 09:00 đến 10:00 ngày 2026-12-15, **When** người dùng hủy lịch hẹn này, **Then** trạng thái lịch hẹn chuyển sang đã hủy và khung giờ 09:00–10:00 có thể được đặt mới cho "Lan".
2. **Given** "Lan" có lịch hẹn từ 09:00–10:00 và 10:15–11:30 trong ngày 2026-12-15 (giờ làm việc 08:00–17:00), **When** người dùng tìm khung giờ trống 60 phút bắt đầu từ 09:00, **Then** hệ thống gợi ý khung 11:30–12:30 (bỏ qua khoảng trống 10:00–10:15 vì chỉ dài 15 phút).
3. **Given** toàn bộ giờ làm việc trong ngày của "Lan" đã kín không còn khoảng trống đủ 60 phút, **When** người dùng tìm khung giờ trống 60 phút trong ngày đó, **Then** hệ thống thông báo rõ không còn khung giờ phù hợp trong ngày.

---

### Edge Cases

- **Thời gian kết thúc nhỏ hơn hoặc bằng thời gian bắt đầu** (ví dụ 10:00–10:00 hoặc 11:00–10:00): Hệ thống từ chối ngay với lỗi xác thực dữ liệu.
- **Thiếu hoặc để trống tiêu đề / người phụ trách** (hoặc chỉ có khoảng trắng): Hệ thống từ chối với lỗi xác thực rõ ràng.
- **Định dạng ngày giờ không hợp lệ**: Hệ thống từ chối với lỗi xác thực, không lưu bản ghi hỏng.
- **Hai lịch hẹn tiếp giáp ranh giới** (09:00–10:00 và 10:00–11:00): Không được coi là trùng lịch và đều được chấp nhận.
- **Một lịch hẹn bao trùm hoàn toàn lịch hẹn khác** (08:00–12:00 so với 09:00–10:00): Phải bị phát hiện là trùng lịch.
- **Hủy lịch hẹn không tồn tại hoặc đã hủy trước đó**: Hệ thống trả về thông báo lỗi phù hợp (không tìm thấy hoặc trạng thái đã hủy), không gây sai lệch dữ liệu.
- **Thời lượng gợi ý không hợp lệ** (nhỏ hơn hoặc bằng 0 phút): Hệ thống từ chối với lỗi xác thực.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow users to create an appointment with required fields: `title` (non-empty text), `assignee` (non-empty text), `startTime` (valid ISO-8601 timestamp with timezone), and `endTime` (valid ISO-8601 timestamp with timezone).
- **FR-002**: System MUST reject appointment creation when `endTime` is earlier than or equal to `startTime`, returning a structured validation error.
- **FR-003**: System MUST detect schedule conflicts against all existing active appointments for the same assignee using half-open interval overlap (`newStart < existingEnd` and `existingStart < newEnd`), rejecting conflicting requests with the list of conflicting appointments.
- **FR-004**: System MUST allow overlapping timestamps when appointments belong to different assignees, and MUST allow adjacent appointments for the same assignee where `newStart == existingEnd` or `newEnd == existingStart`.
- **FR-005**: System MUST allow listing appointments ordered chronologically by `startTime` ascending (with stable tie-breaking by `endTime` and creation order), supporting optional filters by `assignee`, `date` (YYYY-MM-DD), and `includeCancelled` (default false).
- **FR-006**: System MUST allow cancelling an existing active appointment by its identifier, transitioning its status from `scheduled` to `cancelled` and freeing its time slot for future bookings.
- **FR-007**: System MUST reject cancellation requests for non-existent appointment identifiers (not-found error) and for appointments already in `cancelled` status (invalid-state error).
- **FR-008**: System MUST provide a next-available-slot lookup for a given `assignee`, `date`, desired `durationMinutes` (positive integer), optional earliest start time, and configurable workday bounds (default 08:00–17:00), returning the earliest non-overlapping slot that fits within the workday or indicating none is available.
- **FR-009**: When an appointment creation request fails due to conflict, the system SHOULD include the next available slot suggestion on the same date (for the requested duration) when one exists.

### Key Entities *(include if feature involves data)*

- **Appointment**: Đại diện cho một lịch hẹn đã xếp. Thuộc tính: `id` (mã duy nhất), `title` (tiêu đề), `assignee` (tên/mã người phụ trách), `startTime` (thời điểm bắt đầu), `endTime` (thời điểm kết thúc), `status` (`scheduled` hoặc `cancelled`), `createdAt` (thời điểm tạo).
- **TimeSlot**: Khoảng thời gian nửa mở `[startTime, endTime)` dùng để kiểm tra giao cắt và trả về khung giờ trống gợi ý.
- **ConflictDetail**: Thông tin mô tả xung đột gồm danh sách lịch hẹn đang hoạt động bị trùng và tùy chọn khung giờ trống gợi ý gần nhất.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% yêu cầu đặt lịch có khung giờ giao cắt với lịch đang hoạt động của cùng người phụ trách đều bị phát hiện và từ chối chính xác (0 trường hợp đặt trùng lọt qua).
- **SC-002**: 100% cặp lịch hẹn tiếp giáp ranh giới (`end == nextStart`) hoặc khác người phụ trách đều được chấp nhận không báo lỗi giả.
- **SC-003**: Người dùng có thể tạo, xem lọc theo ngày/người phụ trách, hủy và tìm khung giờ trống tiếp theo trong dưới 1 giây cho mỗi thao tác với tập dữ liệu ít nhất 500 lịch hẹn.
- **SC-004**: 100% kịch bản chấp nhận (User Stories 1–3) và tất cả các trường hợp biên đã liệt kê đều được xác minh tự động với kết quả đạt toàn bộ.

## Assumptions

- Phiên bản mẫu thử nghiệm tập trung vào luồng xếp lịch cốt lõi và giao diện web tối giản để kiểm chứng quy trình `spec-kit`; xác thực đăng nhập người dùng và đồng bộ lịch ngoài (Google Calendar/Outlook) nằm ngoài phạm vi tính năng 001.
- Mặc định khung giờ làm việc để gợi ý lịch trống là `08:00` đến `17:00` theo múi giờ `+07:00` (có thể truyền tùy chỉnh nếu cần).
- So sánh tên người phụ trách (`assignee`) không phân biệt chữ hoa/thường và loại bỏ khoảng trắng thừa hai đầu để tránh đặt trùng do gõ khác kiểu chữ (ví dụ `"Lan"` và `" lan "`).
- Dữ liệu phiên bản mẫu sử dụng cơ chế lưu trữ cục bộ đơn giản, không cần máy chủ cơ sở dữ liệu riêng (chi tiết kỹ thuật quyết định ở giai đoạn `/speckit-plan`).
