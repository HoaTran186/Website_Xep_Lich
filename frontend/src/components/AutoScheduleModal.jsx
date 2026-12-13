import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { DEPARTMENT_GROUPS } from '../constants/groups.js';

const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function AutoScheduleModal({
  open,
  onClose,
  onConfirm,
  groups = DEPARTMENT_GROUPS,
  defaultNightTarget = 2,
  nbEligibleCount = 0,
  constraints = [],
  initialExamDayTypes = {},
  busy = false
}) {
  const [avoidWeekendOff, setAvoidWeekendOff] = useState(true);
  const [autoUseNb, setAutoUseNb] = useState(true);
  const [preserveSpecialCells, setPreserveSpecialCells] = useState(true);
  const [generateNightShifts, setGenerateNightShifts] = useState(false);
  const [nightShiftTarget, setNightShiftTarget] = useState(defaultNightTarget);
  const [examDayTypes, setExamDayTypes] = useState(initialExamDayTypes);
  // Default to Group 3 (NV_VAN_PHONG) only; empty array = ALL groups
  const [selectedGroups, setSelectedGroups] = useState(['NV_VAN_PHONG']);

  useEffect(() => {
    if (open) {
      setExamDayTypes(initialExamDayTypes || {});
      setSelectedGroups(['NV_VAN_PHONG']);
      setGenerateNightShifts(false);
      setNightShiftTarget(defaultNightTarget);
    }
  }, [open, initialExamDayTypes, defaultNightTarget]);

  if (!open) return null;

  const toggleGroupScope = (code) => {
    setSelectedGroups((prev) => {
      const exists = prev.includes(code);
      const next = exists ? prev.filter((c) => c !== code) : [...prev, code];
      // If all 4 groups get selected individually, normalize back to "all" ([])
      if (next.length >= groups.length) {
        setGenerateNightShifts(true);
        return [];
      }
      // When scoping to specific group(s) (e.g. only Group 3), default night shifts OFF so night table stays untouched
      setGenerateNightShifts(next.length === 0);
      return next;
    });
  };

  const selectAllGroups = () => {
    setSelectedGroups([]);
    setGenerateNightShifts(true);
  };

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
      examDayTypes,
      ...(selectedGroups.length > 0 ? { targetGroups: selectedGroups } : {})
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

          <div className="group-scope-picker">
            <strong>Phạm vi xếp lịch Ca ngày (giữ nguyên các nhóm không chọn):</strong>
            <div className="group-scope-chips">
              <button
                type="button"
                className={`group-scope-chip ${selectedGroups.length === 0 ? 'selected' : ''}`}
                onClick={selectAllGroups}
              >
                Tất cả {groups.length} nhóm
              </button>
              {groups.map((g) => {
                const isSelected = selectedGroups.includes(g.code);
                return (
                  <button
                    key={g.code}
                    type="button"
                    className={`group-scope-chip ${isSelected ? 'selected' : ''}`}
                    onClick={() => toggleGroupScope(g.code)}
                  >
                    {g.order}. {g.shortLabel || g.label}
                  </button>
                );
              })}
            </div>
          </div>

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
              <strong>Hạn chế nghỉ đông vào Thứ 7 & Chủ nhật</strong>
              <span>Ưu tiên xếp nghỉ vào Thứ 2 – Thứ 6; T7/CN vẫn có thể xếp nghỉ bình thường nhưng giới hạn số người nghỉ thấp.</span>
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
