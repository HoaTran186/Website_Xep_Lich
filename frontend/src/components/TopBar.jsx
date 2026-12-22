import React, { useRef } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Copy,
  Users,
  ShieldAlert,
  FileDown,
  Printer,
  Trash2,
  Undo2,
  Download,
  Upload,
  FileText,
  LogOut
} from 'lucide-react';

function formatVnDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export default function TopBar({
  weekStart,
  dates,
  employeeCount,
  constraintCount = 0,
  pairConflictCount = 0,
  pendingLeaveRequestCount = 0,
  undoCount = 0,
  lastUndoLabel = null,
  loading,
  onPrevWeek,
  onNextWeek,
  onPickDate,
  onOpenAutoModal,
  onCopyPrevWeek,
  onOpenEmployees,
  onOpenConstraints,
  onOpenLeaveRequests,
  onExportPdf,
  exportingPdf = false,
  onUndoWeek,
  onExportBackup,
  onImportBackup,
  onClearWeek,
  onLogout
}) {
  const fileInputRef = useRef(null);
  const rangeLabel =
    dates && dates.length === 7
      ? `${formatVnDate(dates[0])} – ${formatVnDate(dates[6])}`
      : weekStart;

  return (
    <header className="topbar no-print">
      <div className="topbar-brand">
        <div className="brand-logo-wrap">
          <img
            src="/logo-icon.png"
            alt="Trung tâm Đào tạo & Sát hạch Lái xe Sông Tiền"
            className="brand-logo-img"
          />
        </div>
        <div>
          <h1>
            LỊCH TRỰC TUẦN <span className="brand-accent">SÔNG TIỀN</span>
          </h1>
          <p>Trung tâm Đào tạo &amp; Sát hạch Lái xe Sông Tiền</p>
        </div>
      </div>

      <div className="week-nav">
        <button
          type="button"
          className="btn btn-ghost icon-btn"
          onClick={onPrevWeek}
          disabled={loading}
          title="Tuần trước"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="week-pill" title="Chọn ngày bất kỳ để chuyển đến tuần tương ứng">
          <span className="week-range">{rangeLabel}</span>
          <CalendarDays size={15} className="week-cal-icon" />
          <input
            type="date"
            className="week-date-input"
            value={weekStart}
            onChange={(e) => e.target.value && onPickDate(e.target.value)}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch {
                // ignore
              }
            }}
            aria-label="Chọn ngày để chuyển tuần"
          />
        </div>

        <button
          type="button"
          className="btn btn-ghost icon-btn"
          onClick={onNextWeek}
          disabled={loading}
          title="Tuần sau"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onOpenAutoModal}
          disabled={loading}
        >
          <Sparkles size={16} />
          Tự động đề xuất
        </button>

        <button
          type="button"
          className="btn btn-outline"
          onClick={onCopyPrevWeek}
          disabled={loading}
          title="Sao chép lịch từ tuần ngay trước đó"
        >
          <Copy size={15} />
          Chép tuần trước
        </button>

        <button
          type="button"
          className={`btn ${pairConflictCount > 0 ? 'btn-danger-solid' : 'btn-outline'}`}
          onClick={onOpenConstraints}
          disabled={loading}
          title="Quản lý các cặp nhân viên không được nghỉ chung ngày"
        >
          <ShieldAlert size={15} />
          Ràng buộc ({constraintCount})
        </button>

        <button
          type="button"
          className={`btn ${pendingLeaveRequestCount > 0 ? 'btn-danger-solid' : 'btn-outline'}`}
          onClick={onOpenLeaveRequests}
          disabled={loading}
          title="Xem & duyệt đơn xin nghỉ của nhân viên (hoặc lấy link /xin-nghi)"
        >
          <FileText size={15} />
          Đơn xin nghỉ{pendingLeaveRequestCount > 0 ? ` (${pendingLeaveRequestCount})` : ''}
        </button>

        <button
          type="button"
          className="btn btn-outline"
          onClick={onOpenEmployees}
          disabled={loading}
        >
          <Users size={15} />
          Nhân viên ({employeeCount})
        </button>

        <button
          type="button"
          className="btn btn-pdf"
          onClick={onExportPdf}
          disabled={loading || exportingPdf}
          title="Tải trực tiếp file PDF khổ A4 giống biểu mẫu LỊCH TRỰC TUẦN"
        >
          <FileDown size={15} />
          {exportingPdf ? 'Đang xuất...' : 'Xuất PDF'}
        </button>

        <button
          type="button"
          className="btn btn-outline icon-btn"
          onClick={() => window.print()}
          title="In trực tiếp từ trình duyệt"
        >
          <Printer size={15} />
        </button>

        <button
          type="button"
          className="btn btn-outline"
          onClick={onUndoWeek}
          disabled={loading || undoCount === 0}
          title={
            undoCount > 0
              ? `Hoàn tác: ${lastUndoLabel || 'Thao tác gần nhất'} (còn ${undoCount} bước lưu)`
              : 'Chưa có bản lịch trước đó để hoàn tác trong tuần này'
          }
        >
          <Undo2 size={15} />
          Hoàn tác{undoCount > 0 ? ` (${undoCount})` : ''}
        </button>

        <button
          type="button"
          className="btn btn-outline"
          onClick={onExportBackup}
          disabled={loading}
          title="Tải file sao lưu (.json) toàn bộ nhân viên, nhóm, ràng buộc và lịch các tuần"
        >
          <Download size={15} />
          Sao lưu
        </button>

        <button
          type="button"
          className="btn btn-outline"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
          title="Khôi phục toàn bộ dữ liệu từ file sao lưu (.json)"
        >
          <Upload size={15} />
          Khôi phục
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportBackup?.(file);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          className="btn btn-danger-ghost icon-btn"
          onClick={onClearWeek}
          disabled={loading}
          title="Xóa trắng toàn bộ ô lịch của tuần này"
        >
          <Trash2 size={16} />
        </button>

        {onLogout && (
          <button
            type="button"
            className="btn btn-outline icon-btn"
            onClick={onLogout}
            title="Đăng xuất Quản trị viên (khóa màn hình bảng lịch)"
          >
            <LogOut size={15} />
          </button>
        )}
      </div>
    </header>
  );
}
