import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';

const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function AutoScheduleModal({
  open,
  onClose,
  onConfirm,
  defaultNightTarget = 2,
  nbEligibleCount = 0,
  constraints = [],
  initialExamDayTypes = {},
  busy = false
}) {
  const [avoidWeekendOff, setAvoidWeekendOff] = useState(true);
  const [autoUseNb, setAutoUseNb] = useState(true);
  const [preserveSpecialCells, setPreserveSpecialCells] = useState(true);
  const [generateNightShifts, setGenerateNightShifts] = useState(true);
  const [nightShiftTarget, setNightShiftTarget] = useState(defaultNightTarget);
  const [examDayTypes, setExamDayTypes] = useState(initialExamDayTypes);

  useEffect(() => {
    if (open) {
      setExamDayTypes(initialExamDayTypes || {});
    }
  }, [open, initialExamDayTypes]);

  if (!open) return null;

  // Cycle each day chip: Off -> FULL (SH ST) -> COLLEGE (SH CĐ) -> KTM -> Off
  const cycleExamDayType = (dayIdx) => {
    const key = String(dayIdx);
    setExamDayTypes((prev) => {
      const next = { ...prev };
      const cur = next[key];
      if (!cur) next[key] = 'FULL';
      else if (cur === 'FULL') next[key] = 'COLLEGE';
      else if (cur === 'COLLEGE') next[key] = 'KTM';
      else delete next[key];
      return next;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm({
      avoidWeekendOff,
      autoUseNb,
      preserveSpecialCells,
      generateNightShifts,
      nightShiftTarget: Number(nightShiftTarget),
      examDayTypes
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Sparkles size={19} className="text-blue" />
            <h2>Tự động đề xuất lịch tuần</h2>
          </div>
          <button type="button" className="icon-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <p className="modal-desc">
            Hệ thống sẽ tự động chia <strong>1 ngày nghỉ/tuần</strong> cân bằng quân số và xoay vòng
            ngày nghỉ khác tuần trước, đồng thời phân bổ ca trực đêm đều cho nhân sự đủ điều kiện.
          </p>

          {constraints.length > 0 && (
            <div className="auto-constraints-box">
              <strong>Tự động tuân thủ {constraints.length} ràng buộc không nghỉ chung ngày:</strong>
              <div className="auto-constraints-tags">
                {constraints.map((c) => (
                  <span key={c.id} className="constraint-mini-pill">
                    {c.employeeAName} ↔ {c.employeeBName}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="exam-days-picker">
            <strong>Ngày Sát hạch / KTM trong tuần (bấm để đổi: Tắt → ★ SH → CĐ → KTM):</strong>
            <div className="exam-day-chips">
              {SHORT_DAYS.map((label, idx) => {
                const mode = examDayTypes[String(idx)] || null;
                return (
                  <button
                    key={label}
                    type="button"
                    className={`exam-day-chip ${
                      mode === 'FULL'
                        ? 'selected'
                        : mode === 'COLLEGE'
                          ? 'selected-college'
                          : mode === 'KTM'
                            ? 'selected-ktm'
                            : ''
                    }`}
                    onClick={() => cycleExamDayType(idx)}
                  >
                    {mode === 'FULL'
                      ? `★ ${label} (SH)`
                      : mode === 'COLLEGE'
                        ? `CĐ • ${label}`
                        : mode === 'KTM'
                          ? `KTM • ${label}`
                          : label}
                  </button>
                );
              })}
            </div>
            <div className="exam-picker-legend">
              <span><strong>★ SH</strong>: Full Nhóm 1–3 & Diệp/Thúy (trừ phần còn lại Nhóm 4)</span>
              <span>•</span>
              <span><strong>CĐ</strong>: Nhóm 2 sân + Nghĩa + CNTT + Cantin Mỹ/Uyên</span>
              <span>•</span>
              <span><strong>KTM</strong>: Full Nhóm 1 + Nhóm 2 + Nhóm 3</span>
              <span>•</span>
              <span><strong>Diệp/Thúy</strong>: tự đi làm ngày thi/KTM & ngày trước đó</span>
            </div>
          </div>

          <label className="check-option">
            <input
              type="checkbox"
              checked={avoidWeekendOff}
              onChange={(e) => setAvoidWeekendOff(e.target.checked)}
            />
            <div>
              <strong>Hạn chế nghỉ Thứ 7 & Chủ nhật</strong>
              <span>Chỉ xếp ngày nghỉ thường và nghỉ bù NB trong Thứ 2 – Thứ 6 (0% nghỉ cuối tuần).</span>
            </div>
          </label>

          <label className="check-option">
            <input
              type="checkbox"
              checked={autoUseNb}
              onChange={(e) => setAutoUseNb(e.target.checked)}
            />
            <div>
              <strong>
                Tự động bố trí Nghỉ bù (NB) tồn từ tuần trước{' '}
                {nbEligibleCount > 0 && <span className="pill-purple">{nbEligibleCount} NV đang có NB</span>}
              </strong>
              <span>Nhân viên có quỹ NB ≥ 1 sẽ được xếp 5 ngày làm + 1 ngày nghỉ + 1 ngày NB (`5 + 1NB`).</span>
            </div>
          </label>

          <label className="check-option">
            <input
              type="checkbox"
              checked={preserveSpecialCells}
              onChange={(e) => setPreserveSpecialCells(e.target.checked)}
            />
            <div>
              <strong>Giữ nguyên các ô đặc biệt đã đánh dấu (DAT & Nghỉ phép P)</strong>
              <span>Không ghi đè lịch DAT hoặc ngày nghỉ phép P mà bạn đã nhập trước cho tuần này.</span>
            </div>
          </label>

          <label className="check-option">
            <input
              type="checkbox"
              checked={generateNightShifts}
              onChange={(e) => setGenerateNightShifts(e.target.checked)}
            />
            <div>
              <strong>Tự động phân bổ Ca trực đêm (17:00 – 06:30)</strong>
              <span>Chia đều giữa nhân viên được phép trực đêm và hạn chế trực 2 đêm liên tiếp.</span>
            </div>
          </label>

          {generateNightShifts && (
            <div className="inline-field">
              <label htmlFor="night-target">Chỉ tiêu SL trực đêm / ngày:</label>
              <input
                id="night-target"
                type="number"
                min={0}
                max={20}
                value={nightShiftTarget}
                onChange={(e) => setNightShiftTarget(e.target.value)}
              />
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Sparkles size={15} />
              {busy ? 'Đang tính toán...' : 'Áp dụng đề xuất'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
