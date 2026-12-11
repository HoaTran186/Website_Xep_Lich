# Research & Technical Decisions: Hệ thống Xếp Lịch Trực Tuần Nhân Viên

**Feature**: `002-weekly-shift-scheduler` | **Date**: 2026-12-11

## Decision 1: Built-in `node:sqlite` (`DatabaseSync`) on Node.js 24

- **Decision**: Sử dụng module `node:sqlite` tích hợp sẵn trong Node.js v24.22.1 thay vì `better-sqlite3` hoặc `sqlite3`.
- **Rationale**: Chạy trực tiếp trên Windows mà không cần Visual Studio C++ Build Tools / `node-gyp`, hỗ trợ giao dịch đồng bộ nhanh (transaction, WAL, foreign keys, `:memory:` cho test), và tạo file SQLite tiêu chuẩn `backend/data/schedule.db`.
- **Alternatives considered**:
  - *`better-sqlite3`*: Rất nhanh nhưng dễ lỗi biên dịch native trên môi trường Windows thiếu C++ toolchain.
  - *JSON file thuần*: Thiếu khóa ngoại, truy vấn xuyên tuần và giao dịch nguyên tử khi cập nhật hàng loạt.

## Decision 2: Week Key Normalization to ISO Monday (`YYYY-MM-DD`)

- **Decision**: Mọi tuần làm việc được chuẩn hóa về ngày **Thứ 2** (`weekStart`, định dạng `YYYY-MM-DD`), với chỉ số ngày `dayIndex` từ `0` (Thứ 2) đến `6` (Chủ nhật). Tuần mẫu trong PDF (`7/12` – `13/12`) khớp chính xác với Thứ 2 `2026-12-07` đến Chủ nhật `2026-12-13` (ngày 7/12/2026 đúng là Thứ 2!).
- **Rationale**: Tránh sai lệch múi giờ và giúp so sánh thứ tự thời gian giữa các tuần (`week_start < ?`) bằng phép so sánh chuỗi ISO trực tiếp trong SQLite để tính cộng dồn quỹ `NB`.
- **Alternatives considered**:
  - *Mã tuần `2026-W50`*: Khó hiển thị ngày tháng trực quan trên tiêu đề cột (`7/12`, `8/12`, ...) và dễ gây nhầm ở tuần giao năm.

## Decision 3: Deterministic Multi-Week Comp-Off (`NB`) Calculation

- **Decision**: Tính quỹ NB động từ lịch sử SQLite theo thứ tự thời gian:
  - Ở mỗi tuần đã lưu: `earnedNb = (dayWorked === 7 ? 1 : 0)`, `usedNb = count(status === 'NB')`.
  - Quỹ NB đầu tuần `W` = `employee.initialNbBalance + SUM(earnedNb - usedNb của mọi tuần < W)`.
  - Quỹ NB cuối tuần `W` = `openingNb + earnedNb - usedNb`.
- **Rationale**: Nếu người quản lý quay lại tuần trước sửa 1 ô (ví dụ chuyển từ 7 ca xuống 6 ca), số dư NB của mọi tuần sau tự động chính xác mà không lo lệch cache.
- **Alternatives considered**:
  - *Lưu cột `nb_balance` tĩnh trên bảng `employees`*: Rất dễ lệch dữ liệu khi người quản lý chỉnh sửa tuần cũ hoặc xóa/đề xuất lại tuần mới.

## Decision 4: Fair Weekly Auto-Scheduling Algorithm

- **Decision**: Thuật toán đề xuất lịch tuần hoạt động theo 3 bước xác định (deterministic):
  1. **Giữ ô đặc biệt** (nếu bật `preserveSpecialCells`): bảo toàn `LEAVE` (`P`) và `DAT` đã đánh dấu sẵn trong tuần.
  2. **Phân bổ Ca ngày (07:00–17:00)**:
     - Với nhân viên tiêu chuẩn (`targetDayShifts === 6`): cần bố trí `1` ngày `OFF` (và thêm `1` ngày `NB` nếu bật `autoUseNb` và `openingNb >= 1` và còn đủ ngày làm).
     - Chọn ngày nghỉ chỉ trong nhóm **Thứ 2 – Thứ 6 (`0..4`)** khi `avoidWeekendOff = true`, chấm điểm ưu tiên ngày đang có **ít người nghỉ nhất** (cân bằng quân số mỗi ngày) + thưởng điểm tránh lặp lại đúng thứ nghỉ của tuần trước (`prevWeekOffDay`) để xoay vòng công bằng.
     - Với nhân viên đặc thù (`targetDayShifts < 6`, ví dụ `Nghĩa = 3`, `Diệp/Thúy = 3`): ưu tiên giữ mẫu phân bổ ngày của tuần trước hoặc chia đều đủ `targetDayShifts` ngày.
     - Với nhân viên đặc thù `targetDayShifts === 7` (nếu có): mặc định đi làm 7/7 ngày.
  3. **Phân bổ Ca trực đêm (17:00–06:30)**:
     - Với mỗi ngày `0..6`, chọn đủ `nightShiftTarget` (mặc định `2`) nhân viên có `canWorkNight = true`, ưu tiên theo thứ tự: (a) tổng số ca trực đêm trong tuần thấp nhất, (b) không trực đêm ngày liền trước (tránh trực liên tiếp dày), (c) không đang nghỉ `OFF`/`NB`/`LEAVE` ngày đó nếu có thể, (d) xoay vòng theo tuần trước.
- **Rationale**: Bảo đảm 100% không xếp nghỉ T7/CN, chênh lệch người nghỉ T2–T6 tối thiểu (`<= 1`), cân bằng trực đêm công bằng, chạy dưới 5ms cho 33 nhân viên.

## Decision 5: Intuitive Spreadsheet + Brush Interaction in React

- **Decision**: Hỗ trợ song song hai cách thao tác trên lưới lịch:
  - **Chế độ bấm xoay vòng (mặc định)**: Bấm ô Ca ngày để xoay vòng `Làm → Nghỉ → NB → DAT → P`, bấm chuột phải để mở menu chọn nhanh trực tiếp trạng thái; bấm ô Ca trực đêm để bật/tắt trực đêm.
  - **Chế độ Cọ trạng thái (Paint Brush)**: Chọn sẵn 1 trạng thái trên thanh công cụ (`Làm`, `DAT`, `Nghỉ`, `NB`, `Phép P`) rồi bấm hoặc giữ chuột kéo quét nhiều ô liên tiếp cực nhanh.
- **Rationale**: Cực kỳ trực quan với người quen dùng Excel nhưng loại bỏ hoàn toàn thao tác gõ tay dễ sai chính tả và cộng nhầm số ca.
