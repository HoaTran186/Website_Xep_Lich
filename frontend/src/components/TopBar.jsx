import React, { useEffect, useRef, useState } from 'react';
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
  LogOut,
  MoreHorizontal,
  Moon,
  Sun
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
  theme = 'light',
  onToggleTheme,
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
  const moreMenuRef = useRef(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const onDocClick = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const rangeLabel =
    dates && dates.length === 7
      ? `${formatVnDate(dates[0])} – ${formatVnDate(dates[6])}`
      : weekStart;

  const runMoreAction = (fn) => {
    setMoreOpen(false);
    fn?.();
  };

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
          title="Tự động đề xuất lịch cả tuần"
        >
          <Sparkles size={15} />
          Tự xếp
        </button>

        <button
          type="button"
          className={`btn ${pendingLeaveRequestCount > 0 ? 'btn-danger-solid' : 'btn-outline'}`}
          onClick={onOpenLeaveRequests}
          disabled={loading}
          title="Xem & duyệt đơn xin nghỉ của nhân viên (hoặc lấy link /xin-nghi)"
        >
          <FileText size={15} />
          Đơn nghỉ{pendingLeaveRequestCount > 0 ? ` (${pendingLeaveRequestCount})` : ''}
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
          onClick={onUndoWeek}
          disabled={loading || undoCount === 0}
          title={
            undoCount > 0
              ? `Hoàn tác: ${lastUndoLabel || 'Thao tác gần nhất'} (còn ${undoCount} bước lưu)`
              : 'Chưa có bản lịch trước đó để hoàn tác'
          }
        >
          <Undo2 size={15} />
        </button>

        {onToggleTheme && (
          <button
            type="button"
            className="btn btn-outline icon-btn"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng' : 'Chuyển sang Giao diện Tối'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        )}

        <div className="topbar-more-wrap" ref={moreMenuRef}>
          <button
            type="button"
            className={`btn ${pairConflictCount > 0 ? 'btn-danger-solid' : 'btn-outline'}`}
            onClick={() => setMoreOpen((v) => !v)}
            disabled={loading}
            title="Thêm công cụ (Ràng buộc, Chép tuần, Sao lưu, In, Đăng xuất)"
          >
            <MoreHorizontal size={16} />
            Thêm
            {pairConflictCount > 0 && <span className="more-alert-dot" />}
          </button>

          {moreOpen && (
            <div className="topbar-more-menu">
              <button
                type="button"
                className={`tmm-item ${pairConflictCount > 0 ? 'tmm-danger' : ''}`}
                onClick={() => runMoreAction(onOpenConstraints)}
              >
                <ShieldAlert size={15} />
                <span>
                  Ràng buộc nghỉ chung ({constraintCount})
                  {pairConflictCount > 0 ? ` — ${pairConflictCount} xung đột` : ''}
                </span>
              </button>

              <button
                type="button"
                className="tmm-item"
                onClick={() => runMoreAction(onCopyPrevWeek)}
              >
                <Copy size={15} />
                <span>Chép lịch từ tuần trước</span>
              </button>

              <button
                type="button"
                className="tmm-item"
                onClick={() => runMoreAction(() => window.print())}
              >
                <Printer size={15} />
                <span>In trực tiếp từ trình duyệt</span>
              </button>

              <div className="tmm-divider" />

              <button
                type="button"
                className="tmm-item"
                onClick={() => runMoreAction(onExportBackup)}
              >
                <Download size={15} />
                <span>Sao lưu dữ liệu (.json)</span>
              </button>

              <button
                type="button"
                className="tmm-item"
                onClick={() => {
                  setMoreOpen(false);
                  fileInputRef.current?.click();
                }}
              >
                <Upload size={15} />
                <span>Khôi phục từ file (.json)</span>
              </button>

              <div className="tmm-divider" />

              <button
                type="button"
                className="tmm-item tmm-danger"
                onClick={() => runMoreAction(onClearWeek)}
              >
                <Trash2 size={15} />
                <span>Xóa trắng ô lịch tuần này</span>
              </button>

              {onLogout && (
                <button
                  type="button"
                  className="tmm-item"
                  onClick={() => runMoreAction(onLogout)}
                >
                  <LogOut size={15} />
                  <span>Đăng xuất Quản trị viên</span>
                </button>
              )}
            </div>
          )}
        </div>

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
      </div>
    </header>
  );
}
