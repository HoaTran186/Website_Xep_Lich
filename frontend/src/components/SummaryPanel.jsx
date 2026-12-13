import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Moon,
  Award,
  ShieldAlert,
  CalendarOff,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

import MiniCalendar from './MiniCalendar.jsx';

export default function SummaryPanel({
  evaluation,
  employees,
  weekStart,
  dates,
  monthlyEvents,
  onPickDate,
  onOpenMonthlyEvents,
  onFocusEmployee
}) {
  const [expanded, setExpanded] = useState(false);

  if (!evaluation) return null;

  const { stats, warnings, employeeSummaries } = evaluation;

  const nbHolders = employees
    .map((e) => ({ emp: e, sum: employeeSummaries[e.id] }))
    .filter((x) => x.sum && (x.sum.openingNb !== 0 || x.sum.earnedNb > 0 || x.sum.usedNb > 0));

  const leaveHolders = employees
    .map((e) => ({ emp: e, sum: employeeSummaries[e.id] }))
    .filter((x) => x.sum && x.sum.annualLeaveUsedTotal > 0)
    .sort((a, b) => b.sum.annualLeaveUsedTotal - a.sum.annualLeaveUsedTotal);

  const actionWarnings = warnings.filter((w) => w.severity !== 'info');
  const pairWarnings = warnings.filter((w) => w.code === 'PAIR_SAME_DAY_OFF');
  const leaveWarnings = warnings.filter((w) => w.code === 'LEAVE_QUOTA_EXCEEDED');
  const pairConflictCount = stats.pairConflictCount || 0;
  const leaveExceededCount = stats.leaveExceededCount || 0;
  const leaveYear = evaluation.leaveYear || '';

  return (
    <section className="summary-section no-print">
      {pairWarnings.length > 0 && (
        <div className="conflict-alert-banner">
          <div className="conflict-alert-title">
            <ShieldAlert size={17} />
            <strong>Phát hiện {pairWarnings.length} vi phạm ràng buộc nghỉ chung ngày:</strong>
          </div>
          <div className="conflict-alert-chips">
            {pairWarnings.map((w, idx) => (
              <button
                key={`pw-${idx}`}
                type="button"
                className="conflict-chip"
                onClick={() => w.employeeId && onFocusEmployee(w.employeeId)}
              >
                {w.message}
              </button>
            ))}
          </div>
        </div>
      )}

      {leaveWarnings.length > 0 && (
        <div className="conflict-alert-banner">
          <div className="conflict-alert-title">
            <CalendarOff size={17} />
            <strong>Cảnh báo vượt số ngày nghỉ phép năm {leaveYear} (hạn mức 13 ngày/năm):</strong>
          </div>
          <div className="conflict-alert-chips">
            {leaveWarnings.map((w, idx) => (
              <button
                key={`lw-${idx}`}
                type="button"
                className="conflict-chip"
                onClick={() => w.employeeId && onFocusEmployee(w.employeeId)}
              >
                {w.message}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="dashboard-top-grid">
        <div className="kpi-grid kpi-grid-6">
        <div className="kpi-card">
          <div className="kpi-icon kpi-blue">
            <Award size={18} />
          </div>
          <div>
            <div className="kpi-value">{stats.fullWeekCount} NV</div>
            <div className="kpi-label">Làm full 7 ngày (+1 NB)</div>
          </div>
        </div>

        <div className={`kpi-card ${pairConflictCount > 0 ? 'kpi-err-border' : 'kpi-ok-border'}`}>
          <div className={`kpi-icon ${pairConflictCount > 0 ? 'kpi-red' : 'kpi-green'}`}>
            {pairConflictCount > 0 ? <ShieldAlert size={18} /> : <CheckCircle2 size={18} />}
          </div>
          <div>
            <div className="kpi-value">
              {pairConflictCount > 0 ? `${pairConflictCount} xung đột` : '0 xung đột'}
            </div>
            <div className="kpi-label">Ràng buộc nghỉ chung</div>
          </div>
        </div>

        <div className={`kpi-card ${leaveExceededCount > 0 ? 'kpi-err-border' : 'kpi-ok-border'}`}>
          <div className={`kpi-icon ${leaveExceededCount > 0 ? 'kpi-red' : 'kpi-green'}`}>
            <CalendarOff size={18} />
          </div>
          <div>
            <div className="kpi-value">
              {leaveExceededCount > 0 ? `${leaveExceededCount} NV vượt!` : `${leaveHolders.length} NV có P`}
            </div>
            <div className="kpi-label">Phép năm {leaveYear} (13 ngày)</div>
          </div>
        </div>

        <div className={`kpi-card ${stats.weekendOffCount > 0 ? 'kpi-warn-border' : 'kpi-ok-border'}`}>
          <div className={`kpi-icon ${stats.weekendOffCount > 0 ? 'kpi-amber' : 'kpi-green'}`}>
            {stats.weekendOffCount > 0 ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          </div>
          <div>
            <div className="kpi-value">{stats.weekendOffCount} lượt</div>
            <div className="kpi-label">Nghỉ T7 / CN (cần hạn chế)</div>
          </div>
        </div>

        <div className={`kpi-card ${stats.negativeNbCount > 0 ? 'kpi-err-border' : ''}`}>
          <div className={`kpi-icon ${stats.negativeNbCount > 0 ? 'kpi-red' : 'kpi-purple'}`}>
            <Flame size={18} />
          </div>
          <div>
            <div className="kpi-value">{nbHolders.length} NV</div>
            <div className="kpi-label">
              {stats.negativeNbCount > 0
                ? `${stats.negativeNbCount} NV vượt quỹ NB!`
                : 'Có biến động / quỹ Nghỉ bù NB'}
            </div>
          </div>
        </div>

        <div className={`kpi-card ${stats.nightMismatchDays > 0 ? 'kpi-err-border' : 'kpi-ok-border'}`}>
          <div className={`kpi-icon ${stats.nightMismatchDays > 0 ? 'kpi-red' : 'kpi-indigo'}`}>
            <Moon size={18} />
          </div>
          <div>
            <div className="kpi-value">{7 - stats.nightMismatchDays}/7 ngày</div>
            <div className="kpi-label">Đạt chỉ tiêu SL trực đêm</div>
          </div>
        </div>

        <button
          type="button"
          className="kpi-toggle-btn"
          onClick={() => setExpanded((v) => !v)}
        >
          <span>
            Cảnh báo ({actionWarnings.length}) • NB ({nbHolders.length}) • Phép ({leaveHolders.length})
          </span>
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        </div>

        <MiniCalendar
          weekStart={weekStart}
          dates={dates}
          monthlyEvents={monthlyEvents}
          onPickDate={onPickDate}
          onOpenMonthlyEvents={onOpenMonthlyEvents}
        />
      </div>

      {expanded && (
        <div className="summary-drawer summary-drawer-3">
          <div className="drawer-col">
            <h3>Cảnh báo quy tắc tuần này ({actionWarnings.length})</h3>
            {actionWarnings.length === 0 ? (
              <p className="empty-hint ok-text">
                Tuyệt vời! Không có cảnh báo nghỉ T7/CN, vượt quỹ NB hay lệch trực đêm.
              </p>
            ) : (
              <ul className="warning-list">
                {actionWarnings.map((w, idx) => (
                  <li
                    key={`${w.code}-${w.employeeId}-${w.dayIndex}-${idx}`}
                    className={`warning-item sev-${w.severity}`}
                    onClick={() => w.employeeId && onFocusEmployee(w.employeeId)}
                  >
                    <span className="warn-dot" />
                    <span>{w.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="drawer-col">
            <h3>Theo dõi quỹ Nghỉ bù (NB) tuần này</h3>
            {nbHolders.length === 0 ? (
              <p className="empty-hint">Chưa có nhân viên nào có số dư hoặc tích lũy NB.</p>
            ) : (
              <div className="nb-mini-table-wrap">
                <table className="nb-mini-table">
                  <thead>
                    <tr>
                      <th>GV/ NV</th>
                      <th>Đầu tuần</th>
                      <th>Tích (+7 ca)</th>
                      <th>Dùng NB</th>
                      <th>Cuối tuần</th>
                    </tr>
                  </thead>
                  <tbody>
                    {nbHolders.map(({ emp, sum }) => (
                      <tr
                        key={emp.id}
                        className="clickable-row"
                        onClick={() => onFocusEmployee(emp.id)}
                      >
                        <td><strong>{emp.fullName}</strong></td>
                        <td>{sum.openingNb}</td>
                        <td className={sum.earnedNb > 0 ? 'text-green' : ''}>
                          {sum.earnedNb > 0 ? `+${sum.earnedNb}` : '0'}
                        </td>
                        <td className={sum.usedNb > 0 ? 'text-purple' : ''}>
                          {sum.usedNb > 0 ? `-${sum.usedNb}` : '0'}
                        </td>
                        <td className={sum.closingNb < 0 ? 'text-red bold' : sum.closingNb > 0 ? 'text-green bold' : ''}>
                          {sum.closingNb}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="drawer-col">
            <h3>Theo dõi Nghỉ phép năm {leaveYear} (13 ngày/năm)</h3>
            {leaveHolders.length === 0 ? (
              <p className="empty-hint">Chưa có nhân viên nào nghỉ phép (P) trong năm {leaveYear}.</p>
            ) : (
              <div className="nb-mini-table-wrap">
                <table className="nb-mini-table">
                  <thead>
                    <tr>
                      <th>GV/ NV</th>
                      <th>Tuần này</th>
                      <th>Tổng năm</th>
                      <th>Còn lại</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaveHolders.map(({ emp, sum }) => (
                      <tr
                        key={`lv-${emp.id}`}
                        className="clickable-row"
                        onClick={() => onFocusEmployee(emp.id)}
                      >
                        <td><strong>{emp.fullName}</strong></td>
                        <td>{sum.annualLeaveUsedThisWeek}</td>
                        <td className={sum.isLeaveExceeded ? 'text-red bold' : ''}>
                          {sum.annualLeaveUsedTotal}/{sum.annualLeaveQuota}
                        </td>
                        <td className={sum.annualLeaveRemaining < 0 ? 'text-red bold' : sum.annualLeaveRemaining === 0 ? 'text-amber bold' : 'text-green'}>
                          {sum.annualLeaveRemaining < 0
                            ? `Vượt ${Math.abs(sum.annualLeaveRemaining)}`
                            : sum.annualLeaveRemaining}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
