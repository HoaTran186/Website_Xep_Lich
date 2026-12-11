import React from 'react';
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
  RotateCcw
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
  loading,
  onPrevWeek,
  onNextWeek,
  onPickDate,
  onJumpSampleWeek,
  onOpenAutoModal,
  onCopyPrevWeek,
  onOpenEmployees,
  onOpenConstraints,
  onExportPdf,
  exportingPdf = false,
  onClearWeek
}) {
  const rangeLabel =
    dates && dates.length === 7
      ? `${formatVnDate(dates[0])} – ${formatVnDate(dates[6])}`
      : weekStart;

  return (
    <header className="topbar no-print">
      <div className="topbar-brand">
        <div className="brand-icon">
          <CalendarDays size={22} />
        </div>
        <div>
          <h1>LỊCH TRỰC TUẦN</h1>
          <p>Xếp lịch nhân viên • Nghỉ bù (NB) xuyên tuần • Hạn chế nghỉ T7/CN</p>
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

        <div className="week-pill">
          <span className="week-range">{rangeLabel}</span>
          <input
            type="date"
            className="week-date-input"
            value={weekStart}
            onChange={(e) => e.target.value && onPickDate(e.target.value)}
            title="Chọn ngày bất kỳ để chuyển đến tuần tương ứng"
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

        {weekStart !== '2026-12-07' && (
          <button
            type="button"
            className="btn btn-subtle"
            onClick={onJumpSampleWeek}
            disabled={loading}
            title="Quay về tuần mẫu 7/12 – 13/12"
          >
            <RotateCcw size={15} />
            Tuần mẫu
          </button>
        )}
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
          className="btn btn-danger-ghost icon-btn"
          onClick={onClearWeek}
          disabled={loading}
          title="Xóa trắng toàn bộ ô lịch của tuần này"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </header>
  );
}
