# Implementation Plan: Quản lý lịch hẹn & Phát hiện trùng lịch

**Branch**: `001-appointment-conflict-check` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-appointment-conflict-check/spec.md`

## Summary

Xây dựng module lõi xếp lịch và dịch vụ web tối giản cho **Website Xếp Lịch** hỗ trợ: tạo lịch hẹn kèm kiểm tra trùng lịch nửa mở `[start, end)` theo người phụ trách (US1), xem và lọc lịch hẹn theo người phụ trách/ngày/trạng thái hủy theo thứ tự thời gian tăng dần (US2), hủy lịch hẹn giải phóng khung giờ và gợi ý khung giờ trống gần nhất trong giờ làm việc (US3). Hệ thống dùng **Node.js 24 ESM không phụ thuộc thư viện ngoài**, kiểm thử tự động hoàn toàn bằng `node:test` và `node:assert/strict`.

## Technical Context

**Language/Version**: JavaScript (ES Modules) trên Node.js `v24.22.1` (yêu cầu `>=20.0.0`)

**Primary Dependencies**: Không dùng thư viện bên thứ ba (chỉ sử dụng Node.js built-ins: `node:http`, `node:fs`, `node:path`, `node:crypto`, `node:url`, `node:test`, `node:assert/strict`)

**Storage**: In-memory repository làm mặc định (dễ tiêm vào kiểm thử đơn vị), hỗ trợ lưu/tải tệp JSON cục bộ tùy chọn qua tham số cấu hình (`DATA_FILE`)

**Testing**: `node --test` (`node:test` + `node:assert/strict`) cho unit tests (domain), contract tests (HTTP API schema & status codes), và integration tests (kịch bản end-to-end theo User Stories 1–3 + benchmark 500 lịch hẹn)

**Target Platform**: Cross-platform Node.js runtime (đã xác minh chạy trực tiếp trên Windows PowerShell 5.1 và môi trường sandbox offline)

**Project Type**: web-service (domain library + REST JSON API + giao diện web HTML/JS tĩnh tối giản)

**Performance Goals**: Mỗi thao tác tạo, lọc, hủy hoặc tìm khung giờ trống hoàn tất dưới 1 giây (mục tiêu <50ms trong bộ nhớ) với tập dữ liệu >= 500 lịch hẹn (SC-003)

**Constraints**: Zero external npm dependencies (hoạt động 100% offline), ISO-8601 có múi giờ bắt buộc cho mọi timestamp, so sánh `assignee` không phân biệt hoa thường và bỏ khoảng trắng thừa

**Scale/Scope**: Tính năng mẫu 001 gồm 1 domain service, 1 HTTP server, 1 trang web tĩnh tối giản và 3 tầng kiểm thử tự động bao phủ toàn bộ FR-001 đến FR-009

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Pre-Phase 0 Status | Post-Phase 1 Status | Evidence / Design Alignment |
|---|---|---|---|
| **I. Domain-First Core** | PASS | PASS | Toàn bộ logic xác thực, trùng lịch, hủy và gợi ý khung giờ nằm trong `src/domain/` độc lập hoàn toàn với `node:http` và giao diện `public/`. |
| **II. Conflict-Free Scheduling Integrity** | PASS | PASS | `src/domain/time.js` và `src/domain/scheduler.js` áp dụng quy tắc nửa mở `aStart < bEnd && bStart < aEnd` và từ chối `end <= start`. |
| **III. Test-First Verification** | PASS | PASS | Bộ test chia thành `tests/unit/`, `tests/contract/`, `tests/integration/` được tạo và chạy kiểm chứng trước/song song mã nguồn cho mọi FR và edge case. |
| **IV. Clear Contracts & Error Semantics** | PASS | PASS | Hợp đồng HTTP chuẩn hóa tại `contracts/http-api.md` với mã lỗi cấu trúc (`VALIDATION_ERROR`, `CONFLICT`, `NOT_FOUND`, `INVALID_STATE`) và ISO-8601 có timezone. |
| **V. Simplicity & Minimal Dependencies** | PASS | PASS | Không cài thêm gói npm ngoài; sử dụng trực tiếp chuẩn nền tảng Node.js 24. |

**Gate Result**: PASS (0 vi phạm).

## Project Structure

### Documentation (this feature)

```text
specs/001-appointment-conflict-check/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── http-api.md      # Phase 1 output (/speckit-plan command)
├── checklists/
│   └── requirements.md  # Spec quality checklist (/speckit-specify output)
└── tasks.md             # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
package.json
src/
├── domain/
│   ├── errors.js            # Domain error classes & structured serialization
│   ├── time.js              # Strict ISO-8601 + timezone parsing, overlap & workday helpers
│   └── scheduler.js         # Core AppointmentScheduler (create, list, cancel, findNextAvailableSlot)
├── storage/
│   └── json-store.js        # Optional local JSON persistence adapter
└── server/
    ├── app.js               # HTTP router & REST API handlers + static asset serving
    └── index.js             # Runnable server entry point
public/
└── index.html               # Minimal scheduling web UI consuming /api/*
tests/
├── unit/
│   ├── time.test.js         # ISO-8601 validation & half-open interval edge cases
│   └── scheduler.test.js    # Unit tests for FR-001..FR-009 & edge cases
├── contract/
│   └── http-api.test.js     # HTTP contract tests (status codes, schemas, error payloads)
└── integration/
    └── scheduling-flow.test.js # End-to-end US1/US2/US3 journeys + 500-appointment latency check
```

**Structure Decision**: Chọn bố cục **Single project** gọn nhẹ vì dự án mẫu chỉ cần một dịch vụ Node.js thống nhất vừa phục vụ REST API vừa trả về trang web tĩnh `public/index.html`, tách bạch rõ `src/domain/` (lõi nghiệp vụ thuần), `src/storage/` (lưu trữ tùy chọn), và `src/server/` (giao tiếp HTTP).

## Complexity Tracking

Không có vi phạm Hiến pháp dự án (Constitution Check đạt 5/5 nguyên tắc); bảng này để trống theo quy định.
