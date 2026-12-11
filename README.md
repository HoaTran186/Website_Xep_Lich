# Website Xếp Lịch Trực Tuần

Hệ thống xếp lịch trực tuần nhân viên trực quan xây dựng bằng **Node.js (Express + built-in `node:sqlite`)** và **ReactJS (Vite)**, phát triển theo quy trình **GitHub Spec Kit** (`specs/002-weekly-shift-scheduler/`).

## Tính năng chính

- **Bảng Lịch Trực Tuần chuẩn biểu mẫu A4**:
  - 2 khối ca: **Ca ngày (`07:00 – 17:00`)** và **Ca trực đêm (`17:00 – 06:30`)** kèm dòng tổng **`SL trực`**.
  - Phân tách 4 nhóm nhân sự rõ ràng (kèm đếm quân số từng nhóm theo ngày):
    1. **Nhóm 1 — GV chạy DAT** (`Nghĩa` → `T Anh 97`): có lựa chọn `DAT`.
    2. **Nhóm 2 — GV trong sân** (`Tú` → `Quý`): có thể chạy `DAT`.
    3. **Nhóm 3 — NV văn phòng** (`Lâm` → `Tuấn Duy`): không có mục chọn `DAT`.
    4. **Nhóm 4 — Nhóm văn phòng tách riêng** (`Chi` → `Diệp/Thúy`): không có mục chọn `DAT`, tách khu vực riêng; dòng `Diệp/Thúy` hỗ trợ chọn nhanh `Diệp/ Thúy`, `Diệp`, hoặc `Thúy`.
- **Quản lý Nghỉ bù (NB) xuyên tuần & Nghỉ phép năm (13 ngày/năm)**:
  - Đi làm full `7/7` ngày (tô đỏ đậm) tự động tích **`+1 NB`** cho tuần sau; dùng `NB` tự khấu trừ (`5 + 1NB`) và cảnh báo nếu âm quỹ.
  - Tự động cộng dồn số ngày nghỉ phép **`P`** theo năm dương lịch (`đã dùng / 13`) và cảnh báo nổi bật nếu vượt 13 ngày.
  - Cảnh báo hạn chế nghỉ **Thứ 7 / CN** và 2 cột theo dõi nội bộ (`Quỹ NB`, `Phép năm`) tự động ẩn khi xuất file.
- **Ràng buộc cặp không nghỉ chung ngày**:
  - Nạp sẵn 3 cặp mặc định (`Mỹ ↔ Châu`, `Trọng Duy ↔ Hữu Hòa`, `Thanh Sơn ↔ Trọng Duy`) và cho phép thêm/tắt/xóa ngay trên giao diện.
- **Tự động xếp lịch sự kiện (`SH ST`, `SH CĐ`, `KTM`) & Đề xuất lịch tuần**:
  - **`SH ST` (Sát hạch toàn TT)**: tự động xếp làm full cả 4 nhóm (`33/33` NV).
  - **`SH CĐ` (Sát hạch Cao Đẳng)**: tự động xếp làm full Nhóm 2 sân + CNTT (`Thanh Sơn`, `Trọng Duy`, `Hữu Hòa`, `Trúc`) + Cantin (`Mỹ`, `Uyên`).
  - **`KTM`**: tự động xếp làm full Nhóm 1 + Nhóm 2 + Nhóm 3.
  - **`Diệp/Thúy`**: tự động xếp đi làm vào tất cả ngày `SH ST` / `SH CĐ` / `KTM` **và ngày ngay trước đó**.
- **Xuất file PDF A4 trực tiếp**:
  - Tải thẳng file `Lich_Truc_Tuan_<YYYY-MM-DD>.pdf` hỗ trợ đầy đủ dấu tiếng Việt (`pdfkit` + `DejaVuSansCondensed`), căn vừa 1 trang A4.

## Yêu cầu hệ thống

- **Node.js `>= 22.5.0`** (sử dụng `node:sqlite` tích hợp sẵn, không cần cài DB server ngoài).
- **npm `>= 10`**.

## Cài đặt & Khởi chạy

```bash
# 1. Cài dependencies cho backend và frontend
npm --prefix backend install
npm --prefix frontend install

# 2. Build frontend production
npm run build

# 3. Khởi chạy ứng dụng (mở http://127.0.0.1:4000)
npm start
```

### Chế độ lập trình (Development)

```bash
npm run dev:backend   # API Node.js tại http://127.0.0.1:4000
npm run dev:frontend  # React Vite HMR tại http://localhost:5173
```

### Chạy kiểm thử tự động

```bash
npm test
```
