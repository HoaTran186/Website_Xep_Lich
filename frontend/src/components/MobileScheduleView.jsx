import React, { useMemo, useState } from 'react';
import { Sparkles, Moon, Sun, AlertTriangle } from 'lucide-react';
import { DEPARTMENT_GROUPS } from '../constants/groups.js';

const SHORT_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const FULL_DAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

function formatShortDate(iso) {
  if (!iso) return '';
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export default function MobileScheduleView({
  roster,
  dayEmployees,
  nightEmployees,
  onApplyCells,
  onToggleExamDay,
  onAutoGenerateGroup,
  onEditEmployee
}) {
  const [selectedDay, setSelectedDay] = useState(0);
  const [shiftTab, setShiftTab] = useState('DAY'); // 'DAY' | 'NIGHT'

  const groups = roster?.groups?.length ? roster.groups : DEPARTMENT_GROUPS;
  const dates = roster?.dates || [];
  const dayLabels = roster?.meta?.dayLabels || {};
  const examDayTypes = roster?.meta?.examDayTypes || {};
  const dayGrid = roster?.dayGrid || {};
  const nightGrid = roster?.nightGrid || {};
  const summaries = roster?.evaluation?.employeeSummaries || {};
  const dailyDayActiveCounts = roster?.evaluation?.dailyDayActiveCounts || [];
  const dailyNightCounts = roster?.evaluation?.dailyNightCounts || [];
  const nightShiftTarget = roster?.meta?.nightShiftTarget ?? 2;

  const groupedDayEmployees = useMemo(() => {
    return groups
      .map((g) => ({
        group: g,
        members: dayEmployees.filter((e) => (e.departmentGroup || 'NV_VAN_PHONG') === g.code)
      }))
      .filter((sec) => sec.members.length > 0);
  }, [groups, dayEmployees]);

  const currentExamType = examDayTypes[String(selectedDay)] || null;
  const currentDayLabel = dayLabels[String(selectedDay)] || '';

  const handleSetDayStatus = (emp, nextStatus) => {
    const cur = dayGrid[emp.id]?.[String(selectedDay)]?.status || 'NONE';
    const finalStatus = cur === nextStatus ? 'NONE' : nextStatus;
    onApplyCells([
      {
        employeeId: emp.id,
        dayIndex: selectedDay,
        shiftType: 'DAY',
        status: finalStatus,
        customLabel: null
      }
    ]);
  };

  const handleToggleNight = (emp) => {
    const isNight = nightGrid[emp.id]?.[String(selectedDay)]?.status === 'NIGHT';
    onApplyCells([
      {
        employeeId: emp.id,
        dayIndex: selectedDay,
        shiftType: 'NIGHT',
        status: isNight ? 'NONE' : 'NIGHT',
        customLabel: null
      }
    ]);
  };

  return (
    <div className="mobile-sched-shell">
      {/* 7-day quick selector strip */}
      <div className="mobile-day-strip">
        {SHORT_DAYS.map((shortLabel, idx) => {
          const evType = examDayTypes[String(idx)];
          const isWeekend = idx >= 5;
          const isActive = selectedDay === idx;
          return (
            <button
              key={shortLabel}
              type="button"
              className={`mobile-day-pill ${isActive ? 'active' : ''} ${isWeekend ? 'weekend' : ''}`}
              onClick={() => setSelectedDay(idx)}
            >
              <span className="mdp-dow">{shortLabel}</span>
              <span className="mdp-date">{formatShortDate(dates[idx])}</span>
              {evType && (
                <span className={`mdp-ev ev-${evType.toLowerCase()}`}>
                  {evType === 'FULL' ? 'SH' : evType === 'COLLEGE' ? 'CĐ' : 'KTM'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Day Header + Event toggles + Day/Night switch */}
      <div className="mobile-day-bar">
        <div className="mobile-day-bar-top">
          <div>
            <strong>
              {FULL_DAYS[selectedDay]} • {formatShortDate(dates[selectedDay])}
            </strong>
            <span className="mobile-day-stat">
              {shiftTab === 'DAY'
                ? `Ca ngày: ${dailyDayActiveCounts[selectedDay] ?? 0} người đi làm`
                : `Ca đêm: ${dailyNightCounts[selectedDay] ?? 0}/${nightShiftTarget} người trực`}
            </span>
          </div>

          <div className="mobile-shift-switch">
            <button
              type="button"
              className={`mss-btn ${shiftTab === 'DAY' ? 'active' : ''}`}
              onClick={() => setShiftTab('DAY')}
            >
              <Sun size={13} /> Ngày
            </button>
            <button
              type="button"
              className={`mss-btn ${shiftTab === 'NIGHT' ? 'active' : ''}`}
              onClick={() => setShiftTab('NIGHT')}
            >
              <Moon size={13} /> Đêm ({dailyNightCounts[selectedDay] ?? 0})
            </button>
          </div>
        </div>

        {shiftTab === 'DAY' && (
          <div className="mobile-exam-row">
            <span className="mobile-exam-label">Sự kiện ngày:</span>
            {currentExamType ? (
              <button
                type="button"
                className={`mobile-ev-chip active ev-${currentExamType.toLowerCase()}`}
                onClick={() => onToggleExamDay(selectedDay, false, currentExamType)}
              >
                {currentDayLabel || currentExamType} ×
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="mobile-ev-chip"
                  onClick={() => onToggleExamDay(selectedDay, true, 'FULL')}
                >
                  + SH ST
                </button>
                <button
                  type="button"
                  className="mobile-ev-chip"
                  onClick={() => onToggleExamDay(selectedDay, true, 'COLLEGE')}
                >
                  + SH CĐ
                </button>
                <button
                  type="button"
                  className="mobile-ev-chip"
                  onClick={() => onToggleExamDay(selectedDay, true, 'KTM')}
                >
                  + KTM
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Employee Cards */}
      {shiftTab === 'DAY' ? (
        <div className="mobile-group-list">
          {groupedDayEmployees.map(({ group, members }) => {
            const activeInGroup = members.filter((e) => {
              const st = dayGrid[e.id]?.[String(selectedDay)]?.status;
              return st === 'WORK' || st === 'DAT';
            }).length;

            return (
              <div key={group.code} className="mobile-group-card">
                <div className="mobile-group-header">
                  <div className="mobile-group-title">
                    <span className={`group-badge group-${group.order}`}>NHÓM {group.order}</span>
                    <strong>{group.shortLabel || group.label}</strong>
                    <span className="mobile-group-count">
                      {activeInGroup}/{members.length}
                    </span>
                  </div>
                  {group.code === 'NV_VAN_PHONG' && onAutoGenerateGroup && (
                    <button
                      type="button"
                      className="group-auto-btn"
                      onClick={() => onAutoGenerateGroup(group.code, group.shortLabel || group.label)}
                    >
                      <Sparkles size={12} /> Tự xếp
                    </button>
                  )}
                </div>

                <div className="mobile-emp-rows">
                  {members.map((emp) => {
                    const cell = dayGrid[emp.id]?.[String(selectedDay)];
                    const st = cell?.status || 'NONE';
                    const sum = summaries[emp.id];
                    const canDat = Boolean(emp.canDoDat) && group.allowsDat !== false;
                    const hasWarn = sum?.warnings?.some((w) => w !== 'FULL_WEEK_OVERTIME');

                    return (
                      <div key={emp.id} className="mobile-emp-row">
                        <div className="mobile-emp-info" onClick={() => onEditEmployee?.(emp.id)}>
                          <div className="mobile-emp-name">
                            <strong>{emp.fullName}</strong>
                            {hasWarn && <AlertTriangle size={13} className="text-amber" />}
                          </div>
                          <div className="mobile-emp-meta">
                            <span>{sum?.summaryLabel || '0'} ca</span>
                            {sum && sum.closingNb !== 0 && <span>• NB: {sum.closingNb}</span>}
                            <span>
                              • P: {sum?.annualLeaveUsedTotal ?? 0}/{emp.annualLeaveQuota ?? 13}
                            </span>
                          </div>
                        </div>

                        <div className="mobile-status-pills">
                          <button
                            type="button"
                            className={`msp-btn msp-work ${st === 'WORK' ? 'active' : ''}`}
                            onClick={() => handleSetDayStatus(emp, 'WORK')}
                          >
                            Làm
                          </button>
                          {canDat && (
                            <button
                              type="button"
                              className={`msp-btn msp-dat ${st === 'DAT' ? 'active' : ''}`}
                              onClick={() => handleSetDayStatus(emp, 'DAT')}
                            >
                              DAT
                            </button>
                          )}
                          <button
                            type="button"
                            className={`msp-btn msp-off ${st === 'OFF' ? 'active' : ''}`}
                            onClick={() => handleSetDayStatus(emp, 'OFF')}
                          >
                            Nghỉ
                          </button>
                          <button
                            type="button"
                            className={`msp-btn msp-nb ${st === 'NB' ? 'active' : ''}`}
                            onClick={() => handleSetDayStatus(emp, 'NB')}
                          >
                            NB
                          </button>
                          <button
                            type="button"
                            className={`msp-btn msp-leave ${st === 'LEAVE' ? 'active' : ''}`}
                            onClick={() => handleSetDayStatus(emp, 'LEAVE')}
                          >
                            P
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mobile-group-card">
          <div className="mobile-group-header">
            <div className="mobile-group-title">
              <Moon size={15} className="text-blue" />
              <strong>Ca trực đêm (17:00 – 06:30)</strong>
              <span className="mobile-group-count">
                {dailyNightCounts[selectedDay] ?? 0}/{nightShiftTarget}
              </span>
            </div>
          </div>
          <div className="mobile-emp-rows">
            {nightEmployees.map((emp) => {
              const isNight = nightGrid[emp.id]?.[String(selectedDay)]?.status === 'NIGHT';
              const sum = summaries[emp.id];
              return (
                <div key={emp.id} className="mobile-emp-row">
                  <div className="mobile-emp-info" onClick={() => onEditEmployee?.(emp.id)}>
                    <div className="mobile-emp-name">
                      <strong>{emp.fullName}</strong>
                    </div>
                    <div className="mobile-emp-meta">
                      <span>Trực tuần này: {sum?.nightWorked ?? 0} đêm</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`msp-btn msp-night-toggle ${isNight ? 'active' : ''}`}
                    onClick={() => handleToggleNight(emp)}
                  >
                    {isNight ? '🌙 Đang trực đêm' : '+ Xếp trực đêm'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
