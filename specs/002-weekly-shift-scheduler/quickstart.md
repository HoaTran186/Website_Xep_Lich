# Quickstart Validation Guide: Hệ thống Xếp Lịch Trực Tuần Nhân Viên

**Feature**: `002-weekly-shift-scheduler` | **Spec**: [spec.md](./spec.md) | **API Contract**: [http-api.md](./contracts/http-api.md)

## Prerequisites

- Node.js `>= 22.5.0` (đã kiểm chứng trên `v24.22.1` có sẵn `node:sqlite`)
- `npm` `>= 10`

## 1. Install Dependencies

```powershell
npm --prefix backend install
npm --prefix frontend install
```

## 2. Run Automated Tests & Frontend Build

```powershell
npm test
npm run build
```

**Expected Outcome**:
- Tất cả test backend (unit, contract, multi-week SQLite integration) đạt 100% (exit code `0`).
- `frontend/dist` build production thành công không có lỗi.

## 3. Run the Application

- **Chế độ Production (1 lệnh duy nhất, mở tại `http://127.0.0.1:4000`)**:
  ```powershell
  npm start
  ```
- **Chế độ Development (Backend `:4000` + Vite HMR `:5173`)**:
  ```powershell
  npm run dev:backend
  npm run dev:frontend
  ```

## 4. End-to-End Verification Checklist

1. Mở `http://127.0.0.1:4000` → thấy tuần mẫu `07/12/2026 – 13/12/2026` với đủ 2 khối Ca ngày (`07:00–17:00`) & Ca trực đêm (`17:00–06:30`), dòng `SL trực = 2`, các nhân viên làm full `7` ca tô đỏ (`Đồng`, `Phương`, `Đạt`, `Thức`, `Kiều Anh`).
2. Bấm nút **Tuần sau (`14/12/2026`)** → xác nhận 5 nhân viên làm full tuần trước hiện huy hiệu **`+1 NB`** khả dụng.
3. Bấm **Tự động đề xuất lịch tuần** → kiểm tra 100% nhân viên tiêu chuẩn nghỉ trong T2–T6 (`0` nghỉ T7/CN), các nhân viên có quỹ NB được xếp `5 + 1NB`, và `SL trực` cả 7 ngày đều bằng `2`.
4. Thử click hoặc kéo cọ sửa ô lịch → tải lại trình duyệt xác nhận SQLite lưu bền.
5. Mở **Quản lý nhân viên** → thêm 1 nhân viên mới bật quyền trực đêm → xác nhận xuất hiện ngay trên cả 2 khối ca.
