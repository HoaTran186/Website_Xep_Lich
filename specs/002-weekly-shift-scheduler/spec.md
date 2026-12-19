# Feature Specification: Hệ thống Xếp Lịch Trực Tuần Nhân Viên

**Feature Branch**: `002-weekly-shift-scheduler`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "Tạo trang web sắp xếp nhân viên làm việc trong 1 tuần bằng Node.js và ReactJS theo biểu mẫu LỊCH TRỰC TUẦN (2 ca 07:00–17:00 và 17:00–06:30, nhãn Làm/DAT/NB/P/Nghỉ, cột SL trực). 1 nhân viên có thể đi làm full tuần (7 ngày) để tích nghỉ bù sang tuần sau, bình thường mỗi nhân viên nghỉ 1 ngày trong tuần và hạn chế nghỉ T7, CN; có chức năng tự động đề xuất lịch tuần, quản lý thêm/sửa/xóa nhân viên và lưu SQLite cục bộ."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Xem và xếp lịch trực tuần trực quan theo biểu mẫu chuẩn (Priority: P1)

Người quản lý mở trang web để xem bảng **LỊCH TRỰC TUẦN** theo từng tuần (Thứ 2 → CN kèm ngày dương lịch, Thứ 7 & CN nổi bật màu đỏ, hỗ trợ ghi chú đầu ngày như `SH ST` và ghi chú cuối tuần). Bảng gồm 2 khối giống mẫu thực tế:
- **Khối Ca ngày (`07:00 – 17:00`)**: hiển thị cột `Số ca`, `GV/ NV` và 7 ô ngày trong tuần. Người dùng có thể bấm trực tiếp vào từng ô (hoặc chọn "cọ vẽ" trạng thái nhanh rồi click/kéo quét nhiều ô) để chuyển đổi trạng thái: **Đi làm (tên hiển thị)**, **DAT** (màu xanh dương, tính công), **Nghỉ tuần (ô trống)**, **NB (Nghỉ bù)**, **P (Nghỉ phép, màu đỏ)**.
- **Khối Ca trực đêm (`17:00 – 06:30`)**: hiển thị danh sách nhân viên đủ điều kiện trực đêm, bấm vào ô để bật/tắt ca trực đêm và tự động cập nhật dòng **`SL trực`** ở cuối bảng (cảnh báo màu nếu khác mục tiêu mặc định `2` người/ngày).

**Why this priority**: Đây là giao diện thao tác cốt lõi giúp người quản lý thay thế hoàn toàn việc kẻ bảng thủ công, nhìn thấy ngay số ca và cảnh báo trùng/thiếu theo thời gian thực.

**Independent Test**: Mở trang web với dữ liệu mẫu nạp sẵn từ biểu mẫu tuần `07/12/2026 – 13/12/2026`, bấm sửa một ô ca ngày từ `Làm` sang `DAT`, `NB`, `P`, `Nghỉ` và bật/tắt một ô trực đêm; tải lại trang xác nhận dữ liệu lưu bền và `Số ca` + `SL trực` cập nhật chính xác.

**Acceptance Scenarios**:

1. **Given** hệ thống vừa khởi tạo lần đầu, **When** người dùng mở lịch tuần mẫu (`2026-12-07`), **Then** bảng hiển thị đầy đủ 2 khối `07:00–17:00` (~33 GV/NV) và `17:00–06:30` (~19 GV/NV) cùng dòng `SL trực` (`2/ngày`) và định dạng `Số ca` đúng như biểu mẫu (`7` tô đỏ đậm, `5 + 1NB`, `3 + 3 P`, `6`).
2. **Given** nhân viên "Thanh Duy" đang làm 6 ngày (nghỉ Thứ 5), **When** người dùng đánh dấu thêm ca Thứ 5 thành `Làm`, **Then** cột `Số ca` tự động cập nhật thành `7` (tô đỏ đậm), huy hiệu tích lũy hiện `+1 NB cho tuần sau`, và thay đổi được lưu ngay.
3. **Given** nhân viên "Vân" chưa nghỉ ngày nào trong tuần, **When** người dùng chọn cho "Vân" nghỉ ngày Thứ 7 hoặc Chủ nhật, **Then** hệ thống vẫn cho phép lưu nếu quản lý cố tình chọn, nhưng hiển thị cảnh báo trực quan "Hạn chế nghỉ T7/CN" ngay trên ô/dòng và trong bảng tổng hợp cảnh báo tuần.
4. **Given** khối ca trực đêm ngày Thứ 3 đang có 2 người trực (`Đồng`, `Lập`), **When** người dùng tắt ca trực của `Lập`, **Then** `SL trực` Thứ 3 giảm còn `1` và tô cảnh báo thiếu người trực so với mục tiêu `2`.

---

### User Story 2 - Làm full tuần tích lũy Nghỉ bù (NB) và sử dụng sang tuần sau (Priority: P2)

Người quản lý điều hướng linh hoạt giữa các tuần (`Tuần trước` / `Tuần sau` / chọn ngày bất kỳ). Khi một nhân viên đi làm **full 7/7 ngày** ở tuần trước, hệ thống tự động ghi nhận **+1 ngày Nghỉ bù (NB)** vào quỹ NB khả dụng cho các tuần kế tiếp. Ở tuần sau, người quản lý nhìn thấy rõ số dư NB của từng nhân viên, có thể đánh dấu 1 ngày nghỉ là **`NB`** (bên cạnh 1 ngày nghỉ thường → hiển thị `5 + 1NB`), và quỹ NB tự động khấu trừ tương ứng; nếu gán `NB` khi quỹ NB = 0 thì hệ thống cảnh báo vượt quỹ.

**Why this priority**: Đây là quy tắc nghiệp vụ quan trọng nhất người dùng nhấn mạnh ("1 nhân viên có thể đi làm full tuần và có thể nghỉ bù tuần sau").

**Independent Test**: Tạo tuần `W1` với nhân viên "Đồng" làm 7/7 ngày (`+1 NB`). Chuyển sang tuần `W2` kế tiếp, xác nhận số dư NB đầu tuần của "Đồng" là `1`, gán 1 ngày `OFF` + 1 ngày `NB` cho "Đồng" → cột `Số ca` hiện `5 + 1NB` và số dư NB cuối tuần `W2` về `0`.

**Acceptance Scenarios**:

1. **Given** nhân viên "Phương" làm full 7/7 ngày ở tuần `2026-12-07` (và quỹ khởi điểm bằng 0), **When** người quản lý chuyển sang tuần `2026-12-14`, **Then** cột/huy hiệu quỹ NB của "Phương" hiển thị còn `1 NB` khả dụng.
2. **Given** nhân viên "Phương" đang có `1 NB` khả dụng đầu tuần `2026-12-14`, **When** người quản lý xếp cho "Phương" 5 ngày làm + 1 ngày `OFF` + 1 ngày `NB`, **Then** `Số ca` hiển thị `5 + 1NB`, quỹ NB còn lại giảm về `0` và không báo lỗi vượt quỹ.
3. **Given** nhân viên "Lâm" có `0 NB` khả dụng đầu tuần `2026-12-14`, **When** người quản lý gán 1 ô `NB` cho "Lâm", **Then** hệ thống hiển thị cảnh báo "Vượt quỹ NB (thiếu 1 ngày)" để người quản lý kiểm tra lại.

---

### User Story 3 - Tự động đề xuất lịch tuần thông minh (Priority: P3)

Khi mở một tuần mới (hoặc muốn sắp xếp lại nhanh), người quản lý bấm nút **"Tự động đề xuất lịch tuần"** kèm các tùy chọn: giữ nguyên các ô đã khóa/nghỉ phép `P`/lịch `DAT`, tự động dùng quỹ `NB` tồn từ tuần trước (tùy chọn), và số lượng trực đêm mục tiêu (mặc định `2` người/ngày). Hệ thống tự động chia cho mỗi nhân viên bình thường **đúng 1 ngày nghỉ thường rơi vào Thứ 2 – Thứ 6** (hạn chế tối đa Thứ 7 & CN, phân bố đều quân số đi làm giữa các ngày T2–T6, ưu tiên xoay vòng ngày nghỉ khác tuần trước), đồng thời tự phân bổ **ca trực đêm** đủ `SL trực` mỗi ngày và tránh xếp trực đêm liên tiếp quá dày.

**Why this priority**: Giúp tiết kiệm phần lớn thời gian xếp lịch cho hơn 30 nhân viên mỗi tuần mà vẫn tuân thủ chặt quy tắc nghỉ T2–T6 và cân bằng trực đêm.

**Independent Test**: Mở một tuần trống `2026-12-14`, bấm "Tự động đề xuất lịch tuần": xác nhận 100% nhân viên tiêu chuẩn có đúng 1 ngày nghỉ thường nằm trong Thứ 2–Thứ 6 (0 ngày nghỉ rơi T7/CN), số người nghỉ mỗi ngày T2–T6 chênh lệch không quá 1–2 người, mọi ngày đều đạt `SL trực = 2`, và các nhân viên có quỹ NB từ tuần trước được tự động bố trí thêm 1 ngày `NB` trong T2–T6 khi bật tùy chọn.

**Acceptance Scenarios**:

1. **Given** một tuần mới chưa có lịch, **When** người quản lý chạy "Tự động đề xuất lịch tuần", **Then** mỗi nhân viên tiêu chuẩn (chế độ nghỉ 1 ngày/tuần) được xếp 6 ngày làm và 1 ngày nghỉ thường thuộc Thứ 2–Thứ 6; không ai bị tự động xếp nghỉ Thứ 7 hoặc Chủ nhật.
2. **Given** tuần trước nhân viên "Đạt" đã làm 7/7 ngày (`+1 NB`) và người dùng bật tùy chọn "Tự động bố trí nghỉ bù NB", **When** chạy tự động đề xuất cho tuần sau, **Then** "Đạt" được xếp 5 ngày làm + 1 ngày nghỉ thường + 1 ngày `NB` (đều rơi vào T2–T6, hiển thị `5 + 1NB`).
3. **Given** người dùng đã tự đánh dấu sẵn 3 ngày `P` (nghỉ phép) cho "Quyên" hoặc các ô `DAT` cố định, **When** chạy tự động đề xuất với tùy chọn "Giữ các ô đặc biệt (`DAT`, `P`)", **Then** các ô `P`/`DAT` đó được bảo toàn nguyên vẹn.
4. **Given** hệ thống có đủ nhân viên đủ điều kiện trực đêm, **When** chạy tự động đề xuất, **Then** khối ca trực đêm (`17:00–06:30`) có đúng `2` người trực mỗi ngày từ Thứ 2 đến CN và phân bổ đều số ca trực giữa các nhân viên được phép trực đêm.

---

### User Story 4 - Quản lý danh sách nhân viên và cấu hình trực (Priority: P4)

Người quản lý có thể mở ngăn/màn hình **Quản lý nhân viên** để thêm mới, chỉnh sửa, sắp xếp thứ tự hoặc tạm ẩn/xóa nhân viên. Mỗi nhân viên có: tên hiển thị trên cột `GV/ NV`, tên ngắn hiển thị trong ô lịch (ví dụ `Thiên Hòa` → `Hòa`, `T Anh 97` → `T Anh`), nhóm/chế độ làm việc (tiêu chuẩn 6 ca/tuần hay ca linh hoạt/bán thời gian như `Nghĩa`, `Diệp/Thúy`), quyền tham gia **Ca trực đêm (`17:00–06:30`)**, quyền tham gia lịch **`DAT`**, và số dư NB ban đầu (nếu chuyển dữ liệu từ sổ cũ).

**Why this priority**: Danh sách nhân sự thay đổi theo thời gian; CRUD đầy đủ giúp hệ thống dùng được lâu dài thay vì cố định cứng danh sách mẫu.

**Independent Test**: Thêm 1 nhân viên mới "Hoàng Nam" có bật quyền trực đêm → quay lại bảng lịch tuần thấy ngay ở cả 2 khối Ca ngày và Ca trực đêm; sửa tên ngắn → các ô `Làm` cập nhật tên ngắn mới; xóa/vô hiệu hóa nhân viên → ẩn khỏi lịch tuần mới nhưng không làm hỏng dữ liệu các tuần lịch sử.

**Acceptance Scenarios**:

1. **Given** người dùng mở mục Quản lý nhân viên, **When** thêm nhân viên "Hoàng Nam" (tên ngắn "Nam", có trực đêm), **Then** nhân viên xuất hiện ngay trong cả khối Ca ngày và khối Ca trực đêm.
2. **Given** nhân viên "Hữu Hòa" đang tồn tại, **When** người dùng tắt quyền "Trực đêm" của "Hữu Hòa", **Then** "Hữu Hòa" không còn xuất hiện trong khối Ca trực đêm và không được bộ đề xuất tự động gán trực đêm.
3. **Given** người dùng xóa/ngừng hoạt động một nhân viên, **When** chuyển sang tuần mới, **Then** nhân viên đó không xuất hiện trong tuần mới nữa.

---

### Edge Cases

- **Nghỉ quá 1 ngày thường mà không phải NB/P**: Hiển thị cảnh báo "Nghỉ thường > 1 ngày" nhưng vẫn cho phép lưu để xử lý ngoại lệ thực tế.
- **Nhân viên làm bán thời gian / đặc thù** (ví dụ `Nghĩa` làm 3 ca ngày + 4 ca đêm, `Diệp/Thúy` làm 3 ca ngày): Hỗ trợ cấu hình `targetDayShifts` (mặc định `6`, có thể đặt `3` hoặc `7` cho nhân sự đặc thù) để không báo cảnh báo giả và tính NB chính xác (chỉ nhân viên làm đủ `7` ca ngày mới tích `+1 NB`).
- **Tích lũy NB nhiều tuần liên tiếp**: Nếu nhân viên làm full 7 ngày ở cả tuần W1 và tuần W2, quỹ NB đầu tuần W3 phải cộng dồn thành `2 NB` (không bị ghi đè mất tuần W1).
- **Quỹ NB âm (dùng NB trước khi tích lũy)**: Hệ thống cảnh báo rõ trên giao diện và không chặn thao tác chỉnh tay, đồng thời phản ánh đúng số dư âm sang tuần sau cho đến khi được làm bù lại.
- **Nhân viên làm full 7 ngày nhưng lại đặt cả ô `NB`**: Không thể xảy ra vì 7 ô ngày đều đã là `WORK`/`DAT`; mỗi ngày chỉ có đúng 1 trạng thái ca ngày.
- **Danh sách nhân viên trực đêm ít hơn `SL trực` mục tiêu**: Bộ tự động xếp lịch gán tối đa số người khả dụng và trả về cảnh báo thiếu nhân sự trực đêm thay vì treo hay lỗi.
- **Thao tác in ấn**: Giao diện có chế độ In (`window.print()`) ẩn thanh công cụ để in/xuất PDF gọn trên 1 trang A4 gần giống biểu mẫu gốc.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST store and manage employees with attributes: `id`, `fullName` (cột `GV/ NV`), `shortName` (nhãn hiển thị trong ô làm việc), `displayOrder`, `canWorkDay` (mặc định `true`), `canWorkNight` (mặc định `false`), `canDoDat` (mặc định `false`), `targetDayShifts` (mặc định `6`, số nguyên `0..7`), `initialNbBalance` (mặc định `0`), and `active` (`true`/`false`).
- **FR-002**: System MUST pre-seed an idempotent sample dataset matching the provided weekly roster (`2026-12-07`, ~33 employees in day shift `07:00–17:00` and ~19 eligible employees in night shift `17:00–06:30`, including `DAT`, `P`, `NB`, full-week `7` shifts, day sub-labels `SH ST` on Thứ 3 & Thứ 7, and night `SL trực = 2/day`) when the database is empty.
- **FR-003**: System MUST organize schedules by ISO week starting on Monday (`weekStart`: `YYYY-MM-DD`, days `0..6` = Thứ 2 → CN) with editable weekly metadata: per-day sub-tags (e.g. `SH ST`), `nightShiftTarget` (default `2`), and weekly `notes` (`Ghi chú`).
- **FR-004**: System MUST support 5 day-shift cell states (`WORK`, `DAT`, `OFF`, `NB`, `LEAVE`) and 2 night-shift cell states (`NONE`, `NIGHT`) per employee per day, persisting every update immediately to local SQLite storage.
- **FR-005**: System MUST compute each employee's weekly `Số ca` summary automatically:
  - Day shifts worked = count of `WORK` + `DAT`.
  - Format display label matching the roster convention: e.g., `7` (flagged as full week), `6`, `5 + 1NB`, `3 + 3 P`, `4 + 1NB + 1P`.
  - Night shifts worked = count of `NIGHT` cells (`0..7`).
  - Daily night-duty total row (`SL trực`) = sum of `NIGHT` assignments per day across active night-eligible employees.
- **FR-006**: System MUST calculate comp-off (`NB`) balances chronologically across weeks:
  - For any week, `earnedNb = (dayShiftsWorked === 7 ? 1 : 0)` and `usedNb = count(NB)`.
  - Opening NB balance for week `W` = `initialNbBalance` + sum of `(earnedNb - usedNb)` across all persisted weeks strictly earlier than `W`.
  - Closing NB balance for week `W` = `openingNb + earnedNb - usedNb`.
- **FR-007**: System MUST detect and return structured warnings for each week without blocking manual overrides:
  - `WEEKEND_OFF`: employee has `OFF` or `NB` on Thứ 7 (day 5) or CN (day 6).
  - `FULL_WEEK_OVERTIME`: employee works `7/7` day shifts (informational badge showing `+1 NB`).
  - `EXCESS_OFF`: standard employee (`targetDayShifts === 6`) has more than 1 regular `OFF` day.
  - `NEGATIVE_NB`: employee's closing NB balance is `< 0`.
  - `NIGHT_COVERAGE_MISMATCH`: any day's `SL trực` differs from `nightShiftTarget`.
- **FR-008**: System MUST provide an Auto-Suggest Weekly Schedule action (`auto-generate`) for any target week with configurable options (`preserveSpecialCells` default `true`, `autoUseNb` default `true`, `nightShiftTarget` default `2`, `avoidWeekendOff` default `true`):
  - Assigns each standard employee (`targetDayShifts === 6`) exactly 1 `OFF` day within Thứ 2–Thứ 6 (days `0..4`), never Thứ 7/CN when `avoidWeekendOff` is enabled, rotating off-days away from the previous week's off-day and balancing daily headcount evenly across Mon–Fri.
  - When `autoUseNb` is enabled and an employee has `openingNb >= 1`, automatically assigns 1 `NB` day within Mon–Fri (distinct from their `OFF` day, leaving 5 workdays → `5 + 1NB`).
  - Assigns `NIGHT` shifts across eligible employees (`canWorkNight = true`) to reach `nightShiftTarget` per day while distributing total night shifts fairly and minimizing consecutive overnight shifts.
- **FR-009**: System MUST support copying a previous week's schedule into a target week and resetting/clearing a week's assignments for quick iteration.
- **FR-010**: System MUST provide an intuitive ReactJS web UI with:
  - Visual weekly grid mirroring the `LỊCH TRỰC TUẦN` table (blue weekday headers, red T7/CN headers, sticky employee column, color-coded cells for `WORK`, `DAT`, `NB`, `P`, `OFF`, red bold `7`).
  - Quick interaction modes: click-to-cycle or paint-brush toolbar (`Làm`, `DAT`, `Nghỉ`, `NB`, `Phép P`) supporting click & drag-paint across cells.
  - Week navigation (previous/next week, jump to week), auto-suggest modal/panel, employee management drawer/modal (Add/Edit/Delete/Toggle night duty), live warning summary panel, and clean print view.
- **FR-011**: System MUST support configurable **No-Same-Day-Off Pair Constraints** (`off_day_constraints`) between pairs of employees (pre-seeded with `Mỹ ↔ Châu`, `Trọng Duy ↔ Hữu Hòa`, `Thanh Sơn ↔ Trọng Duy`):
  - Two constrained employees MUST NOT both be off (`OFF`, `NB`, or `LEAVE`) on the same day.
  - `evaluateWeek` MUST flag any same-day-off violation with an `error`-severity `PAIR_SAME_DAY_OFF` warning and cell-level partner conflict metadata.
  - `generateWeeklySchedule` MUST schedule constrained employees first (highest constraint degree first) and exclude any day on which a constrained partner is already off (`OFF`/`NB`/`LEAVE`) so generated rosters have 0 pair-conflict violations whenever feasible.
  - UI MUST provide a management modal to view, add, toggle, or remove pair constraints and highlight violating cells clearly on the schedule grid.
- **FR-012**: System MUST track annual paid leave (`LEAVE` / `P`) per employee per calendar year against a configurable `annualLeaveQuota` (default `13` days/year) plus optional `initialLeaveUsed` (default `0`):
  - Count every `LEAVE` day across all saved weeks falling in the same calendar year (`YYYY`) as the viewed week (resolving exact calendar date for cross-year weeks).
  - Return per-employee `leaveYear`, `annualLeaveQuota`, `annualLeaveUsedOtherWeeks`, `annualLeaveUsedThisWeek`, `annualLeaveUsedTotal`, `annualLeaveRemaining`, and `isLeaveExceeded`.
  - When `annualLeaveUsedTotal > annualLeaveQuota`, emit an `error`-severity `LEAVE_QUOTA_EXCEEDED` warning without blocking manual overrides, increment `stats.leaveExceededCount`, and highlight the employee's leave counter and `P` cells in the UI.
- **FR-013**: System MUST categorize employees into 4 distinct department groups (`departmentGroup`) displayed in clearly separated sections on the weekly grid, with group-based `DAT` eligibility enforcement:
  - `GV_DAT` (**GV chạy DAT**, `Nghĩa` → `T Anh 97`): `canDoDat = true` (DAT allowed).
  - `GV_SAN` (**GV trong sân**, `Tú` → `Quý`): `canDoDat = true` (DAT allowed).
  - `NV_VAN_PHONG` (**NV văn phòng**, `Lâm` → `Tuấn Duy`): `canDoDat = false` (DAT disallowed).
  - `NV_HO_TRO` (**Nhóm văn phòng tách riêng**, `Chi` → `Diệp/Thúy`): `canDoDat = false` (DAT disallowed), visually separated from `NV_VAN_PHONG` for independent tracking and constraints.
  - Attempting to assign `status = 'DAT'` to an employee with `canDoDat = false` MUST be rejected (`400 VALIDATION_ERROR`) by the backend API, and the UI MUST hide `DAT` from click-cycling, context menu, and paint-brush application for those employees.
  - Each group section header MUST display per-day active headcount for that group, and both toolbar filtering and `ConstraintModal` dropdowns MUST group employees by `departmentGroup`.
- **FR-014**: System MUST provide direct A4 PDF file export (`GET /api/weeks/:weekStart/export/pdf`) generating a downloadable `Lich_Truc_Tuan_<weekStart>.pdf` with full Vietnamese Unicode typography, matching the dual-block `07:00–17:00` & `17:00–06:30` layout, 4-group thick dividers, color-coded `DAT`/`P`/`NB`/`7`, `SL trực` row, and weekly notes, triggered by a dedicated **Xuất PDF** button in the top toolbar.
- **FR-015**: System MUST support **Exam Day (`Sát hạch` / `SH ST`) Full-Staffing Automation**:
  - Any day whose label matches `SH` / `Sát hạch` (case-insensitive, e.g. `SH ST`, `Sát hạch`) is recognized as an exam day (`examDays`).
  - Required personnel on a `FULL` (`SH ST`) Sát hạch day MUST include all active day-shift employees in Group 1 (`GV_DAT`), Group 2 (`GV_SAN`), Group 3 (`NV_VAN_PHONG`), plus `Diệp/Thúy` from Group 4 (`NV_HO_TRO` / Nhóm Vincom); the remaining Group 4 staff (`Chi`, `Quyên`, `Giang`, `Ngân`) are NOT required on Sát hạch days.
  - Marking a day as Sát hạch (via day-header toggle `POST /api/weeks/:weekStart/exam-day` or updating `dayLabels` with a Sát hạch label) MUST automatically set all required employees who are `OFF`, `NB`, or unassigned on that day (plus `Diệp/Thúy` on the preceding day) to `WORK` (preserving existing `DAT` and `LEAVE` cells) while leaving non-`Diệp/Thúy` Group 4 staff untouched.
  - `generateWeeklySchedule` MUST exclude all exam days from regular `OFF`/`NB` scheduling for required employees (including `Nghĩa` & `Diệp/Thúy`) unless locked on `LEAVE`, while allowing non-`Diệp/Thúy` Group 4 staff to rest normally.
  - `evaluateWeek` MUST emit an `EXAM_DAY_OFF` warning only when a required employee is manually set to `OFF` or `NB` on an exam day (or `Diệp/Thúy` on the preceding day).
- **FR-016**: System MUST distinguish **Sát hạch Cao Đẳng (`SH CĐ`)** (`examType = 'COLLEGE'`) from full-center Sát hạch (`SH ST`, `examType = 'FULL'`):
  - Labels matching `SH CĐ` / `SH CD` / `Cao Đẳng` classify as `COLLEGE` exam days; other `SH` / `Sát hạch` labels classify as `FULL` exam days.
  - Required personnel for `COLLEGE` exam days (`isRequiredForCollegeExam`) MUST automatically include all employees in Group 2 (`GV_SAN`: `Tú`, `Thức`, `Lộc`, `Thanh Duy`, `Kiệt`, `Hoàng Duy`, `Quý`) plus `Nghĩa`, CNTT (`Thanh Sơn`, `Hữu Hòa`, `Trọng Duy`, `Trúc`), and Cantin (`Mỹ`, `Uyên`), configurable via `employees.required_on_college_exam`.
  - Enabling `SH CĐ` on a day (via `POST /api/weeks/:weekStart/exam-day` or inline label) MUST auto-fill `WORK` ONLY for required college-exam personnel (preserving `DAT` and `LEAVE`), while leaving non-required staff unaffected.
  - `generateWeeklySchedule` MUST guarantee 100% full staffing for all required college-exam personnel on `COLLEGE` exam days while allowing non-required staff to take regular days off, and `evaluateWeek` MUST emit `EXAM_DAY_OFF` only when a required college-exam employee is `OFF`/`NB` on a `SH CĐ` day.
- **FR-017**: System MUST support **KTM (`examType = 'KTM'`)** days and **Diệp/Thúy Event & Prep-Day Automation**:
  - Labels matching `KTM` classify as `KTM` event days.
  - Required personnel on a `KTM` day MUST automatically include all employees in Group 1 (`GV_DAT`), Group 2 (`GV_SAN`), and Group 3 (`NV_VAN_PHONG`), plus `Diệp/Thúy`.
  - For `Diệp/Thúy` (event-prep staff), whenever any day `d` is marked `FULL` (`SH ST`), `COLLEGE` (`SH CĐ`), or `KTM`, the system MUST automatically schedule `Diệp/Thúy` as `WORK` on BOTH day `d` AND the preceding day `d - 1` (when `d > 0`), and emit an `EXAM_DAY_OFF` warning if manually set to `OFF`/`NB` on either day.
- **FR-018**: System MUST support a configurable `defaultFullNight` flag on employees (pre-enabled for `Đồng`):
  - Any new/unsaved week MUST pre-populate all 7 night shifts (`0..6`) for active `defaultFullNight` employees and persist them when the week is initialized (still allowing manual single-night overrides).
  - `generateWeeklySchedule` MUST always assign all 7 night shifts to `defaultFullNight` employees first and distribute only the remaining daily `nightShiftTarget` slots fairly among other night-eligible employees.
- **FR-019**: System MUST support a configurable `fixedOffDay` (`0..6`, nullable) on employees (pre-set to `6` = Chủ nhật for `Vân`):
  - Any new, cleared, or unsaved week MUST automatically pre-populate `WORK` on all days except `fixedOffDay` (`Mon–Sat`) and `OFF` on `fixedOffDay` (`Sun`) for active `fixedOffDay` day employees, persisting cleanly when initialized while still allowing manual overrides.
  - `generateWeeklySchedule` MUST schedule employees with a `fixedOffDay` as `OFF` on `fixedOffDay` and `WORK` on all remaining non-locked days (preserving `LEAVE`/`DAT` and assigning `NB` on a weekday if `autoUseNb` applies).
  - `evaluateWeek` and the schedule grid MUST NOT emit a `WEEKEND_OFF` warning when an employee rests on their configured `fixedOffDay`.
- **FR-020**: System MUST allow administrators to rename the 4 department groups (`GV_DAT`, `GV_SAN`, `NV_VAN_PHONG`, `NV_HO_TRO`) and persist custom group labels/descriptions in SQLite (`GET /api/groups`, `PATCH /api/groups/:code`), immediately reflecting updated names across the schedule grid, group filter, employee modal, and constraint modal without altering underlying group rules (`canDoDat`, `SH CĐ`, `KTM`).
- **FR-021**: System MUST support multi-cell selection on both Day (`07:00–17:00`) and Night (`17:00–06:30`) grids — via a dedicated **Chọn nhiều ô** (`SELECT`) toolbar mode (click-drag rectangular selection), `Ctrl/Cmd + Click/Drag` additive toggling, and `Shift + Click` range selection — surfacing a floating bulk action bar, multi-cell right-click context menu, and `Delete`/`Esc` shortcuts to apply batch status updates (`WORK`, `DAT` with non-DAT group guard, `OFF`, `NB`, `LEAVE`, custom labels, `NIGHT`/`NONE`) in a single atomic API transaction.
- **FR-022**: System MUST support **Per-Group Auto-Scheduling** (specifically enabling 1-click auto-scheduling for Group 3 `NV_VAN_PHONG` — NV văn phòng, or any selected subset of `targetGroups` via `POST /api/weeks/:weekStart/auto-generate`):
  - Only active day employees in `targetGroups` are regenerated; all non-target groups (and Night Shifts when `generateNightShifts: false`) remain untouched while non-target OFF/NB/LEAVE cells are still respected for any cross-group pair constraints.
  - Within each scheduled group (such as Group 3's 13 office staff), the solver MUST balance weekday off-days evenly across Mon–Fri (`groupWeekdayOffLoad`), enforce all active pair constraints (`Mỹ ↔ Châu`, `Trọng Duy ↔ Hữu Hòa`, `Thanh Sơn ↔ Trọng Duy`, plus any user-added pairs) using MRV + degree ordering, keep `Vân` Mon–Sat `WORK` + Sun `OFF`, preserve `LEAVE` (`P`), redeem `NB` credits, and obey all `SH ST` / `SH CĐ` / `KTM` days.
  - UI MUST expose both a 1-click **✨ Tự xếp** button directly on each group header row and a **Phạm vi xếp lịch Ca ngày** group selector inside `AutoScheduleModal`.
- **FR-023**: System MUST automatically capture a SQLite snapshot (`week_snapshots`, up to 15 per week) before destructive or bulk week operations (`clearWeekShifts`, `autoGenerateWeek`, `copyFromWeek`) and provide `POST /api/weeks/:weekStart/undo` + a 1-click **Hoàn tác** button (in both `TopBar` and the post-clear toast) to restore the previous week state cleanly.
- **FR-024**: System MUST provide full JSON backup & restore (`GET /api/backup/export`, `POST /api/backup/restore`) covering `department_groups`, `employees`, `off_day_constraints`, `weeks`, and `shift_assignments`, accessible via **Sao lưu** and **Khôi phục** buttons in `TopBar`.
- **FR-025**: System MUST support a **Monthly Event Calendar Planner** (`monthly_events` table + `GET/PUT/DELETE /api/monthly-events`) allowing administrators to pre-schedule `SH ST` (`FULL`), `SH CĐ` (`COLLEGE`), and `KTM` dates across an entire month in advance; whenever any week containing those dates is opened, initialized, or auto-scheduled, the system MUST automatically apply the corresponding day labels and pre-fill `WORK` for all required personnel (including `Diệp/Thúy` on the preceding day).
- **FR-026**: System MUST provide a dedicated **Employee Leave Request Portal** (`/xin-nghi`) and **Admin Review Workflow** (`leave_requests` table + `GET/POST /api/leave-requests`, `PATCH/DELETE /api/leave-requests/:id`):
  - Employees can select their name, pick a date, choose leave type (`OFF` = Nghỉ ngày trong tuần, `LEAVE` = Nghỉ phép năm `P`, `NB` = Nghỉ bù `NB`), enter a reason, and submit their request without accessing the admin schedule editor.
  - Administrators can review pending/approved/rejected requests from `TopBar` (**Đơn xin nghỉ**), copy the `/xin-nghi` link with 1 click, and Approve (`Duyệt & đưa vào lịch`), Reject, or Delete requests.
  - Approving a request MUST immediately write the requested status (`OFF`, `LEAVE`, or `NB`) to `shift_assignments` for that date AND `generateWeeklySchedule` MUST honor and lock all `APPROVED` requests during auto-scheduling while ensuring constrained partners avoid overlapping off-days.

### Key Entities *(include if feature involves data)*

- **Employee**: Thông tin nhân sự (`id`, `fullName`, `shortName`, `displayOrder`, `canWorkDay`, `canWorkNight`, `canDoDat`, `targetDayShifts`, `initialNbBalance`, `active`).
- **WeekPlan**: Metadata của một tuần làm việc định danh theo `weekStart` (Thứ 2 `YYYY-MM-DD`), gồm `dayLabels` (ví dụ `{ "1": "SH ST", "5": "SH ST" }`), `nightShiftTarget`, và `notes`.
- **ShiftAssignment**: Ô lịch gắn với `(weekStart, employeeId, dayIndex 0..6, shiftType 'DAY'|'NIGHT')` mang giá trị `status` (`WORK`, `DAT`, `OFF`, `NB`, `LEAVE` cho `DAY`; `NIGHT` cho `NIGHT`) và tùy chọn `customLabel` (ví dụ `Diệp` vs `Diệp/ Thúy`).
- **WeeklyEvaluation**: Đối tượng tính toán động trả về cho giao diện gồm bảng thống kê từng nhân viên (`dayWorked`, `datCount`, `offCount`, `nbCount`, `leaveCount`, `summaryLabel`, `openingNb`, `earnedNb`, `closingNb`, `nightWorked`), tổng `SL trực` 7 ngày, và danh sách cảnh báo có cấu trúc.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Khi chạy "Tự động đề xuất lịch tuần" cho 33 nhân viên trên tuần trống, 100% nhân viên tiêu chuẩn có đúng 1 ngày nghỉ thường nằm trong Thứ 2–Thứ 6 (0% rơi T7/CN), chênh lệch số người nghỉ giữa các ngày T2–T6 `<= 2`, và 7/7 ngày đạt đủ `SL trực = 2`.
- **SC-002**: 100% nhân viên làm full `7/7` ngày ở tuần `W` được tự động cộng `+1 NB` sang tuần `W+1`, và khi sử dụng `1 NB` ở tuần `W+1` quỹ NB về `0` với nhãn `5 + 1NB`.
- **SC-003**: Toàn bộ thao tác sửa 1 ô lịch, tải cả tuần, hoặc tự động đề xuất 33 nhân viên phản hồi và lưu xuống SQLite dưới 500ms.
- **SC-004**: 100% kiểm thử tự động phía backend (unit + contract + integration) đạt và bản build production ReactJS hoàn tất không lỗi.

## Assumptions

- Ứng dụng chạy đơn người dùng quản trị cục bộ (chưa yêu cầu đăng nhập phân quyền ở v1 để vào xếp lịch ngay).
- Nếu nhân viên nghỉ phép `P` (ví dụ `3 P`), ngày phép `P` không tính là ngày nghỉ thường `OFF` và không trừ vào quỹ `NB`.
- Khi bật "Tự động đề xuất lịch tuần", các nhân viên có `targetDayShifts < 6` (nhân viên bán thời gian/đặc thù như `Nghĩa`, `Diệp/Thúy`) được giữ số ngày làm tương ứng `targetDayShifts` của họ thay vì ép làm 6 ngày.
- Trong bảng ca ngày mẫu, dòng `Diệp/Thúy` đôi khi hiển thị `Diệp` hoặc `Diệp/ Thúy` tùy ngày → hỗ trợ `customLabel` tùy chọn trên từng ô (mặc định hiển thị `shortName`).
