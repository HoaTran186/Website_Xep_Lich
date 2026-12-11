import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ShieldAlert, Moon, Edit3, Link2 } from 'lucide-react';
import { DEPARTMENT_GROUPS } from '../constants/groups.js';

const DAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];

/**
 * Returns selectable work-label variants for an employee.
 * For combined rows like "Diệp/Thúy", returns ["Diệp/ Thúy", "Diệp", "Thúy"].
 */
function getWorkLabelOptions(emp) {
  const parts = (emp.fullName || '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  const options = [{ label: emp.shortName, customLabel: null }];
  if (parts.length > 1) {
    for (const part of parts) {
      if (part !== emp.shortName) {
        options.push({ label: part, customLabel: part });
      }
    }
  }
  return options;
}

function getCycleSequence(emp) {
  const workOptions = getWorkLabelOptions(emp).map((opt) => ({
    status: 'WORK',
    customLabel: opt.customLabel
  }));
  return [
    { status: 'OFF', customLabel: null },
    ...workOptions,
    ...(emp.canDoDat ? [{ status: 'DAT', customLabel: null }] : []),
    { status: 'NB', customLabel: null },
    { status: 'LEAVE', customLabel: null }
  ];
}

function shortDate(iso) {
  if (!iso) return '';
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
}

export default function ScheduleTable({
  roster,
  filteredDayEmployees,
  filteredNightEmployees,
  brushMode,
  focusedEmployeeId,
  onBatchCellChange,
  onMetaChange,
  onToggleExamDay,
  onEditEmployee,
  onRenameGroup,
  onBlockedAction
}) {
  const [contextMenu, setContextMenu] = useState(null);
  const [editingTagDay, setEditingTagDay] = useState(null);
  const [tagDraft, setTagDraft] = useState('');
  const [editingGroupCode, setEditingGroupCode] = useState(null);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState(roster?.meta?.notes || '');
  const [nightTargetDraft, setNightTargetDraft] = useState(
    String(roster?.meta?.nightShiftTarget ?? 2)
  );

  // Drag-paint buffer for fluid multi-cell painting in one API save
  const dragRef = useRef({
    active: false,
    shiftType: null,
    targetStatus: null,
    pending: new Map()
  });
  const [previewCells, setPreviewCells] = useState({});

  useEffect(() => {
    setNotesDraft(roster?.meta?.notes || '');
    setNightTargetDraft(String(roster?.meta?.nightShiftTarget ?? 2));
  }, [roster?.weekStart, roster?.meta?.notes, roster?.meta?.nightShiftTarget]);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  useEffect(() => {
    const handleMouseUp = () => {
      if (!dragRef.current.active) return;
      const updates = Array.from(dragRef.current.pending.values());
      dragRef.current = { active: false, shiftType: null, targetStatus: null, pending: new Map() };
      setPreviewCells({});
      if (updates.length > 0) {
        onBatchCellChange(updates);
      }
    };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, [onBatchCellChange]);

  if (!roster) return null;

  const { dates, meta, dayGrid, nightGrid, evaluation, constraints = [] } = roster;
  const summaries = evaluation?.employeeSummaries || {};
  const examDayTypes = meta?.examDayTypes || evaluation?.examDayTypes || {};

  // Map employeeId -> list of constrained partner names for subtle UI badge/tooltip
  const partnerNamesByEmp = {};
  for (const c of constraints) {
    if (c.active === false) continue;
    if (!partnerNamesByEmp[c.employeeAId]) partnerNamesByEmp[c.employeeAId] = [];
    if (!partnerNamesByEmp[c.employeeBId]) partnerNamesByEmp[c.employeeBId] = [];
    partnerNamesByEmp[c.employeeAId].push(c.employeeBName);
    partnerNamesByEmp[c.employeeBId].push(c.employeeAName);
  }

  const getEffectiveDayCell = (empId, dayIndex) => {
    const key = `DAY:${empId}:${dayIndex}`;
    if (previewCells[key]) return previewCells[key];
    return dayGrid?.[empId]?.[dayIndex] || { status: 'OFF', customLabel: null };
  };

  const getEffectiveNight = (empId, dayIndex) => {
    const key = `NIGHT:${empId}:${dayIndex}`;
    if (previewCells[key] !== undefined) return previewCells[key].status === 'NIGHT';
    return Boolean(nightGrid?.[empId]?.[dayIndex]);
  };

  const nextDayCell = (current, emp) => {
    const seq = getCycleSequence(emp);
    const curLabel = current.status === 'WORK' ? current.customLabel || null : null;
    const idx = seq.findIndex(
      (step) => step.status === current.status && (step.customLabel || null) === curLabel
    );
    if (idx === -1) return seq[1] || { status: 'WORK', customLabel: null };
    return seq[(idx + 1) % seq.length];
  };

  const nextWorkVariant = (current, emp) => {
    const opts = getWorkLabelOptions(emp);
    if (opts.length <= 1 || current.status !== 'WORK') {
      return { status: 'WORK', customLabel: null };
    }
    const curLabel = current.customLabel || null;
    const idx = opts.findIndex((o) => (o.customLabel || null) === curLabel);
    const nextOpt = opts[(idx + 1) % opts.length];
    return { status: 'WORK', customLabel: nextOpt.customLabel };
  };

  const stageCell = (empId, dayIndex, shiftType, status, customLabel = null) => {
    const key = `${shiftType}:${empId}:${dayIndex}`;
    const item = { employeeId: empId, dayIndex, shiftType, status, customLabel };
    dragRef.current.pending.set(key, item);
    setPreviewCells((prev) => ({ ...prev, [key]: { status, customLabel } }));
  };

  const handleDayMouseDown = (e, emp, dayIndex) => {
    if (e.button !== 0) return; // Left click only
    e.preventDefault();
    if (brushMode === 'DAT' && !emp.canDoDat) {
      onBlockedAction?.(`"${emp.fullName}" thuộc nhóm văn phòng nên không có lựa chọn chạy DAT.`);
      return;
    }
    const current = getEffectiveDayCell(emp.id, dayIndex);
    let target;
    if (brushMode === 'CYCLE') {
      target = nextDayCell(current, emp);
    } else if (brushMode === 'WORK') {
      target = nextWorkVariant(current, emp);
    } else {
      target = { status: brushMode, customLabel: null };
    }

    dragRef.current = {
      active: true,
      shiftType: 'DAY',
      targetStatus: target.status,
      pending: new Map()
    };
    stageCell(emp.id, dayIndex, 'DAY', target.status, target.customLabel);
  };

  const handleDayMouseEnter = (emp, dayIndex) => {
    if (!dragRef.current.active || dragRef.current.shiftType !== 'DAY') return;
    if (brushMode === 'CYCLE') return; // Drag-paint only in explicit brush modes
    const targetStatus = dragRef.current.targetStatus;
    if (targetStatus === 'DAT' && !emp.canDoDat) return; // Skip non-DAT rows while dragging
    stageCell(emp.id, dayIndex, 'DAY', targetStatus, null);
  };

  const handleDayContextMenu = (e, emp, dayIndex) => {
    e.preventDefault();
    const current = getEffectiveDayCell(emp.id, dayIndex);
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 210),
      y: Math.min(e.clientY, window.innerHeight - 260),
      emp,
      dayIndex,
      current
    });
  };

  const handleNightMouseDown = (e, emp, dayIndex) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const isCurrentlyNight = getEffectiveNight(emp.id, dayIndex);
    const targetStatus = isCurrentlyNight ? 'NONE' : 'NIGHT';
    dragRef.current = {
      active: true,
      shiftType: 'NIGHT',
      targetStatus,
      pending: new Map()
    };
    stageCell(emp.id, dayIndex, 'NIGHT', targetStatus, null);
  };

  const handleNightMouseEnter = (emp, dayIndex) => {
    if (!dragRef.current.active || dragRef.current.shiftType !== 'NIGHT') return;
    stageCell(emp.id, dayIndex, 'NIGHT', dragRef.current.targetStatus, null);
  };

  const commitDayTag = (dayIndex) => {
    const nextLabels = { ...(meta?.dayLabels || {}) };
    const clean = tagDraft.trim();
    if (clean) nextLabels[String(dayIndex)] = clean;
    else delete nextLabels[String(dayIndex)];
    setEditingTagDay(null);
    onMetaChange({ dayLabels: nextLabels });
  };

  const startEditGroup = (group) => {
    if (!onRenameGroup) return;
    setEditingGroupCode(group.code);
    setGroupNameDraft(group.shortLabel || group.label || '');
  };

  const commitGroupName = async (group) => {
    const clean = groupNameDraft.trim();
    setEditingGroupCode(null);
    if (!clean || clean === group.shortLabel || !onRenameGroup) return;
    try {
      await onRenameGroup(group.code, { label: clean, shortLabel: clean });
    } catch {
      // Toast error handled by parent
    }
  };

  const commitNotes = () => {
    if (notesDraft !== (meta?.notes || '')) {
      onMetaChange({ notes: notesDraft });
    }
  };

  const commitNightTarget = () => {
    const num = Number(nightTargetDraft);
    if (Number.isInteger(num) && num >= 0 && num <= 20 && num !== meta?.nightShiftTarget) {
      onMetaChange({ nightShiftTarget: num });
    } else {
      setNightTargetDraft(String(meta?.nightShiftTarget ?? 2));
    }
  };

  const applyContextStatus = (status, customLabel = null) => {
    if (!contextMenu) return;
    const { emp, dayIndex } = contextMenu;
    setContextMenu(null);
    onBatchCellChange([
      { employeeId: emp.id, dayIndex, shiftType: 'DAY', status, customLabel }
    ]);
  };

  const handleCustomLabelPrompt = () => {
    if (!contextMenu) return;
    const { emp, dayIndex, current } = contextMenu;
    setContextMenu(null);
    const val = window.prompt(
      `Nhập nhãn hiển thị riêng cho ${emp.fullName} (${DAY_NAMES[dayIndex]}), để trống để dùng mặc định "${emp.shortName}":`,
      current.customLabel || emp.shortName
    );
    if (val === null) return;
    onBatchCellChange([
      {
        employeeId: emp.id,
        dayIndex,
        shiftType: 'DAY',
        status: 'WORK',
        customLabel: val.trim() || null
      }
    ]);
  };

  return (
    <div className="roster-card">
      <div className="print-only-header">
        <h2>
          LỊCH TRỰC TUẦN ({shortDate(dates[0])} – {shortDate(dates[6])})
        </h2>
      </div>

      <div className="table-scroll">
        <table className="roster-table">
          <thead>
            <tr className="date-strip-row">
              <th colSpan={2} className="title-corner">
                LỊCH TRỰC TUẦN
              </th>
              <th className="title-strip-filler no-print-col" />
              <th className="title-strip-filler no-print-col" />
              <th className="title-strip-filler" />
              {dates.map((d, idx) => (
                <th key={d} className={`date-cell ${idx >= 5 ? 'col-weekend' : ''}`}>
                  {shortDate(d)}
                </th>
              ))}
            </tr>

            <tr className="header-main-row">
              <th className="col-time sticky-c1">Giờ</th>
              <th className="col-count sticky-c2">Số ca</th>
              <th
                className="col-nb sticky-c3 header-system no-print-col"
                title="Chỉ hiển thị trên hệ thống (tự động ẩn khi Xuất PDF / In) • Quỹ Nghỉ bù: Đầu tuần → Cuối tuần"
              >
                <div>Quỹ NB</div>
                <span className="sys-col-hint">chỉ xem web</span>
              </th>
              <th
                className="col-leave sticky-c4 header-system no-print-col"
                title={`Chỉ hiển thị trên hệ thống (tự động ẩn khi Xuất PDF / In) • Nghỉ phép P năm ${evaluation?.leaveYear || ''}`}
              >
                <div>Phép {evaluation?.leaveYear || ''}</div>
                <span className="sys-col-hint">chỉ xem web</span>
              </th>
              <th className="col-name sticky-c5">GV/ NV</th>
              {DAY_NAMES.map((dayName, idx) => {
                const isWeekend = idx >= 5;
                const tag = meta?.dayLabels?.[String(idx)] || '';
                const dayExamType = examDayTypes[String(idx)] || null;
                return (
                  <th
                    key={dayName}
                    className={`day-header ${isWeekend ? 'header-weekend' : 'header-weekday'} ${
                      dayExamType ? `header-exam-${dayExamType.toLowerCase()}` : ''
                    }`}
                  >
                    <div className="day-title">{dayName}</div>
                    {editingTagDay === idx ? (
                      <input
                        className="tag-inline-input"
                        autoFocus
                        value={tagDraft}
                        onChange={(e) => setTagDraft(e.target.value)}
                        onBlur={() => commitDayTag(idx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitDayTag(idx);
                          if (e.key === 'Escape') setEditingTagDay(null);
                        }}
                        placeholder="SH ST / SH CĐ / KTM"
                      />
                    ) : (
                      <div className="day-header-controls">
                        {dayExamType ? (
                          <>
                            <button
                              type="button"
                              className={
                                dayExamType === 'COLLEGE'
                                  ? 'exam-college-pill'
                                  : dayExamType === 'KTM'
                                    ? 'exam-ktm-pill'
                                    : 'exam-active-pill'
                              }
                              onClick={() => {
                                setEditingTagDay(idx);
                                setTagDraft(tag);
                              }}
                              title={
                                dayExamType === 'COLLEGE'
                                  ? 'Sát hạch Cao Đẳng (tự động full Nhóm 2 sân + Nghĩa + CNTT + Cantin Mỹ, Uyên + Diệp/Thúy cả ngày trước) • Bấm để sửa nhãn'
                                  : dayExamType === 'KTM'
                                    ? 'KTM (tự động full Nhóm 1 + Nhóm 2 + Nhóm 3 + Diệp/Thúy cả ngày trước) • Bấm để sửa nhãn'
                                    : 'Sát hạch toàn trung tâm (tự động full 100% + Diệp/Thúy cả ngày trước) • Bấm để sửa nhãn'
                              }
                            >
                              {dayExamType === 'COLLEGE'
                                ? `CĐ • ${tag || 'SH CĐ'}`
                                : dayExamType === 'KTM'
                                  ? `KTM${tag && tag !== 'KTM' ? ` • ${tag}` : ''}`
                                  : `★ ${tag || 'SH ST'}`}
                            </button>
                            <button
                              type="button"
                              className="exam-off-x no-print"
                              onClick={() => onToggleExamDay?.(idx, false, dayExamType)}
                              title="Tắt ngày sự kiện"
                            >
                              ×
                            </button>
                          </>
                        ) : (
                          <>
                            {tag && (
                              <button
                                type="button"
                                className="day-tag-btn has-tag"
                                onClick={() => {
                                  setEditingTagDay(idx);
                                  setTagDraft(tag);
                                }}
                                title="Bấm để sửa nhãn ngày"
                              >
                                {tag}
                              </button>
                            )}
                            <button
                              type="button"
                              className="exam-add-btn no-print"
                              onClick={() => onToggleExamDay?.(idx, true, 'FULL')}
                              title={`Đặt ${dayName} là Sát hạch toàn TT (SH ST) — full tất cả NV + Diệp/Thúy ngày trước`}
                            >
                              +SH
                            </button>
                            <button
                              type="button"
                              className="exam-add-btn exam-add-cd-btn no-print"
                              onClick={() => onToggleExamDay?.(idx, true, 'COLLEGE')}
                              title={`Đặt ${dayName} là Sát hạch Cao Đẳng (SH CĐ) — full Nhóm 2 sân + Nghĩa + CNTT + Cantin Mỹ, Uyên + Diệp/Thúy`}
                            >
                              +CĐ
                            </button>
                            <button
                              type="button"
                              className="exam-add-btn exam-add-ktm-btn no-print"
                              onClick={() => onToggleExamDay?.(idx, true, 'KTM')}
                              title={`Đặt ${dayName} là KTM — full Nhóm 1 + Nhóm 2 + Nhóm 3 + Diệp/Thúy (cả ngày trước)`}
                            >
                              +KTM
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          {/* === BLOCK 1: CA NGÀY 07:00 - 17:00 (4 NHÓM TÁCH BIỆT) === */}
          <tbody>
            {(() => {
              const groupDefs = roster.groups?.length ? roster.groups : DEPARTMENT_GROUPS;
              const groupedSections = groupDefs
                .map((g) => ({
                  group: g,
                  members: filteredDayEmployees.filter(
                    (e) => (e.departmentGroup || 'NV_VAN_PHONG') === g.code
                  )
                }))
                .filter((sec) => sec.members.length > 0);

              const totalDayRows =
                filteredDayEmployees.length + groupedSections.length;
              let renderedFirstTimeCell = false;
              let globalRowIdx = 0;

              return groupedSections.map((sec, secIdx) => {
                // Daily active headcount within this specific group
                const groupDailyActive = [0, 0, 0, 0, 0, 0, 0];
                for (const m of sec.members) {
                  for (let d = 0; d < 7; d++) {
                    const st = getEffectiveDayCell(m.id, d).status;
                    if (st === 'WORK' || st === 'DAT') groupDailyActive[d]++;
                  }
                }

                const showTimeOnHeader = !renderedFirstTimeCell;
                if (showTimeOnHeader) renderedFirstTimeCell = true;

                return (
                  <React.Fragment key={`grp-${sec.group.code}`}>
                    <tr className={`group-divider-row group-theme-${sec.group.code}`}>
                      {showTimeOnHeader && (
                        <td
                          rowSpan={totalDayRows}
                          className="time-span-cell sticky-c1"
                        >
                          <div className="time-span-inner">
                            <span>07:00</span>
                            <span className="time-line" />
                            <span>17:00</span>
                          </div>
                        </td>
                      )}
                      <td className="group-order-td sticky-c2">
                        <span className="group-order-pill">Nhóm {sec.group.order}</span>
                      </td>
                      <td className="group-meta-td sticky-c3 no-print-col">
                        <span className="group-count-pill">{sec.members.length} NV</span>
                      </td>
                      <td className="group-meta-td sticky-c4 no-print-col">
                        <span
                          className={`group-dat-pill ${
                            sec.group.allowsDat ? 'dat-yes' : 'dat-no'
                          }`}
                        >
                          {sec.group.allowsDat ? 'Có DAT' : 'Không DAT'}
                        </span>
                      </td>
                      <td className="group-header-cell sticky-c5" title={`${sec.group.label} • Bấm để đổi tên nhóm`}>
                        {editingGroupCode === sec.group.code ? (
                          <input
                            className="group-name-input"
                            value={groupNameDraft}
                            maxLength={60}
                            autoFocus
                            onChange={(e) => setGroupNameDraft(e.target.value)}
                            onBlur={() => commitGroupName(sec.group)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitGroupName(sec.group);
                              } else if (e.key === 'Escape') {
                                setEditingGroupCode(null);
                              }
                            }}
                          />
                        ) : (
                          <button
                            type="button"
                            className="group-name-btn"
                            onClick={() => startEditGroup(sec.group)}
                            title="Bấm để đổi tên nhóm"
                          >
                            <strong>{sec.group.shortLabel}</strong>
                            <Edit3 size={12} className="group-edit-icon no-print" />
                          </button>
                        )}
                      </td>
                      {groupDailyActive.map((cnt, dIdx) => (
                        <td
                          key={`gc-${sec.group.code}-${dIdx}`}
                          className={`group-day-count ${dIdx >= 5 ? 'group-day-wknd' : ''}`}
                          title={`${sec.group.label}: ${cnt}/${sec.members.length} NV đi làm ${DAY_NAMES[dIdx]}`}
                        >
                          {cnt}/{sec.members.length}
                        </td>
                      ))}
                    </tr>

                    {sec.members.map((emp, memberIdx) => {
                      const rowIdx = globalRowIdx++;
                      const sum = summaries[emp.id] || {
                        summaryLabel: '0',
                        isFullWeek: false,
                        openingNb: 0,
                        earnedNb: 0,
                        usedNb: 0,
                        closingNb: 0,
                        weekendOffDays: [],
                        warnings: []
                      };
                      const isFocused = focusedEmployeeId === emp.id;
                      const isGroupStartPrint = memberIdx === 0 && secIdx > 0;

                      return (
                        <tr
                          key={`day-${emp.id}`}
                          id={`emp-row-${emp.id}`}
                          className={`${rowIdx % 2 === 1 ? 'row-alt' : ''} ${
                            isFocused ? 'row-focused' : ''
                          } ${isGroupStartPrint ? 'group-first-row-print' : ''}`}
                        >
                          <td
                            className={`count-cell sticky-c2 ${sum.isFullWeek ? 'count-full-week' : ''} ${
                              sum.warnings.includes('EXCESS_OFF') ? 'count-warn' : ''
                            }`}
                            title={`Làm: ${sum.workCount} | DAT: ${sum.datCount} | Nghỉ: ${sum.offCount} | NB: ${sum.nbCount} | Phép P: ${sum.leaveCount}`}
                          >
                            {sum.summaryLabel}
                          </td>

                          <td className="nb-cell sticky-c3 no-print-col">
                            <span
                              className={`nb-badge ${
                                sum.closingNb < 0
                                  ? 'nb-neg'
                                  : sum.earnedNb > 0
                                    ? 'nb-earn'
                                    : sum.usedNb > 0
                                      ? 'nb-use'
                                      : sum.openingNb > 0
                                        ? 'nb-avail'
                                        : 'nb-zero'
                              }`}
                              title={`Đầu tuần: ${sum.openingNb} | Tích: +${sum.earnedNb} | Dùng: -${sum.usedNb} | Cuối tuần: ${sum.closingNb}`}
                            >
                              {sum.earnedNb > 0
                                ? `${sum.openingNb}→${sum.closingNb} (+1)`
                                : sum.usedNb > 0
                                  ? `${sum.openingNb}→${sum.closingNb}`
                                  : sum.openingNb !== 0
                                    ? `${sum.openingNb} NB`
                                    : '—'}
                            </span>
                          </td>

                          <td className="leave-cell sticky-c4 no-print-col">
                            {(() => {
                              const used = sum.annualLeaveUsedTotal ?? 0;
                              const quota = sum.annualLeaveQuota ?? 13;
                              const rem = sum.annualLeaveRemaining ?? quota - used;
                              const exceeded = Boolean(sum.isLeaveExceeded);
                              const atLimit = !exceeded && quota > 0 && used === quota;
                              const cls = exceeded
                                ? 'leave-exceeded'
                                : atLimit
                                  ? 'leave-full'
                                  : used > 0
                                    ? 'leave-used'
                                    : 'leave-zero';
                              const tooltip = exceeded
                                ? `VƯỢT QUỸ PHÉP NĂM ${sum.leaveYear}: Đã nghỉ ${used}/${quota} ngày (vượt ${Math.abs(rem)} ngày) • Tuần này: ${sum.annualLeaveUsedThisWeek || 0} | Tuần khác: ${sum.annualLeaveUsedOtherWeeks || 0} | Trước đó: ${sum.initialLeaveUsed || 0}`
                                : `Nghỉ phép năm ${sum.leaveYear || ''}: Đã dùng ${used}/${quota} ngày (còn ${rem} ngày) • Tuần này: ${sum.annualLeaveUsedThisWeek || 0} | Tuần khác: ${sum.annualLeaveUsedOtherWeeks || 0} | Trước đó: ${sum.initialLeaveUsed || 0}`;
                              return (
                                <span className={`leave-badge ${cls}`} title={tooltip}>
                                  {used}/{quota}
                                  {exceeded ? ' !' : ''}
                                </span>
                              );
                            })()}
                          </td>

                          <td
                            className="name-cell sticky-c5"
                            onClick={() => onEditEmployee(emp.id)}
                            title={
                              partnerNamesByEmp[emp.id]?.length
                                ? `Nhóm: ${sec.group.label} • Không nghỉ chung với: ${partnerNamesByEmp[emp.id].join(', ')} • Bấm để sửa nhân viên`
                                : `Nhóm: ${sec.group.label} • Bấm để chỉnh sửa thông tin nhân viên`
                            }
                          >
                            <div className="name-cell-inner">
                              <span className="name-with-lock">
                                {emp.fullName}
                                {partnerNamesByEmp[emp.id]?.length > 0 && (
                                  <span
                                    className="constraint-link-badge no-print"
                                    title={`Không nghỉ chung với: ${partnerNamesByEmp[emp.id].join(', ')}`}
                                  >
                                    <Link2 size={11} />
                                  </span>
                                )}
                              </span>
                              <Edit3 size={12} className="edit-hint-icon no-print" />
                            </div>
                          </td>

                          {DAY_NAMES.map((_, dayIdx) => {
                            const cell = getEffectiveDayCell(emp.id, dayIdx);
                            const hasSavedCell = dayGrid?.[emp.id]?.[dayIdx] !== undefined;
                            const isWeekend = dayIdx >= 5;
                            const dayExamType = examDayTypes[String(dayIdx)] || null;
                            const nextDayExamType =
                              dayIdx < 6 ? examDayTypes[String(dayIdx + 1)] || null : null;
                            const isDiepThuy =
                              /di[ệe]p/i.test(emp.fullName || '') &&
                              /th[úu]y/i.test(emp.fullName || '');
                            const isExamOffWarn =
                              hasSavedCell &&
                              (cell.status === 'OFF' || cell.status === 'NB') &&
                              Boolean(sum.examOffDays?.includes(dayIdx));
                            const isPrepOnlyWarn =
                              isExamOffWarn && !dayExamType && isDiepThuy && Boolean(nextDayExamType);
                            const isConfiguredFixedOff =
                              emp.fixedOffDay !== null &&
                              emp.fixedOffDay !== undefined &&
                              Number(emp.fixedOffDay) === dayIdx;
                            const isWeekendOffWarn =
                              isWeekend &&
                              (cell.status === 'OFF' || cell.status === 'NB') &&
                              !isConfiguredFixedOff &&
                              emp.targetDayShifts >= 6;
                            const pairConflicts = sum.pairConflictDays?.[dayIdx] || [];
                            const hasPairConflict = pairConflicts.length > 0;
                            const conflictPartners = pairConflicts.map((p) => p.partnerName).join(', ');
                            const isOverLeaveCell = cell.status === 'LEAVE' && Boolean(sum.isLeaveExceeded);
                            const isDatBlocked = brushMode === 'DAT' && !emp.canDoDat;

                            let displayText = '';
                            if (cell.status === 'WORK') {
                              displayText = cell.customLabel || emp.shortName;
                            } else if (cell.status === 'DAT') {
                              displayText = 'DAT';
                            } else if (cell.status === 'LEAVE') {
                              displayText = 'P';
                            } else if (cell.status === 'NB') {
                              displayText = 'NB';
                            }

                            return (
                              <td
                                key={dayIdx}
                                className={`shift-cell status-${cell.status.toLowerCase()} ${
                                  isWeekend ? 'weekend-tint' : ''
                                } ${isWeekendOffWarn || isExamOffWarn ? 'weekend-off-warn' : ''} ${
                                  hasPairConflict ? 'pair-conflict-cell' : ''
                                } ${isOverLeaveCell && !hasPairConflict ? 'leave-exceeded-cell' : ''} ${
                                  isDatBlocked ? 'dat-blocked-cell' : ''
                                }`}
                                onMouseDown={(e) => handleDayMouseDown(e, emp, dayIdx)}
                                onMouseEnter={() => handleDayMouseEnter(emp, dayIdx)}
                                onContextMenu={(e) => handleDayContextMenu(e, emp, dayIdx)}
                                title={
                                  isDatBlocked
                                    ? `${emp.fullName} (${sec.group.label}) không có lựa chọn chạy DAT`
                                    : hasPairConflict
                                      ? `VI PHẠM RÀNG BUỘC: ${emp.fullName} đang nghỉ chung ${DAY_NAMES[dayIdx]} với ${conflictPartners}!`
                                      : isOverLeaveCell
                                        ? `CẢNH BÁO VƯỢT PHÉP NĂM: ${emp.fullName} đã nghỉ ${sum.annualLeaveUsedTotal}/${sum.annualLeaveQuota} ngày phép!`
                                        : isExamOffWarn
                                          ? isPrepOnlyWarn
                                            ? `Cảnh báo: ${DAY_NAMES[dayIdx]} là ngày trước ${nextDayExamType === 'KTM' ? 'KTM' : nextDayExamType === 'COLLEGE' ? 'Sát hạch Cao Đẳng' : 'Sát hạch'} — ${emp.fullName} cần đi làm chuẩn bị!`
                                            : dayExamType === 'KTM'
                                              ? `Cảnh báo: ${DAY_NAMES[dayIdx]} là ngày KTM — ${emp.fullName} cần làm full!`
                                              : dayExamType === 'COLLEGE'
                                                ? `Cảnh báo: ${DAY_NAMES[dayIdx]} là Sát hạch Cao Đẳng (SH CĐ) — ${emp.fullName} cần làm full!`
                                                : `Cảnh báo: ${DAY_NAMES[dayIdx]} là ngày Sát hạch (SH) — ${emp.fullName} đang nghỉ (cần làm full)!`
                                          : isWeekendOffWarn
                                            ? `Cảnh báo: ${emp.fullName} nghỉ ${DAY_NAMES[dayIdx]} (hạn chế nghỉ T7/CN). Bấm chuột phải để chọn nhanh.`
                                            : `${emp.fullName} • ${DAY_NAMES[dayIdx]} • Chuột trái để đổi, chuột phải để mở menu`
                                }
                              >
                                <div className="cell-content">
                                  <span>{displayText}</span>
                                  {hasPairConflict ? (
                                    <span className="pair-conflict-tag no-print">
                                      <ShieldAlert size={12} /> Trùng {conflictPartners}
                                    </span>
                                  ) : isOverLeaveCell ? (
                                    <span className="over-leave-tag no-print">
                                      Vượt phép
                                    </span>
                                  ) : isExamOffWarn ? (
                                    <span className="exam-warn-tag no-print">
                                      <AlertTriangle size={11} />{' '}
                                      {isPrepOnlyWarn
                                        ? 'Chuẩn bị'
                                        : dayExamType === 'KTM'
                                          ? 'KTM'
                                          : dayExamType === 'COLLEGE'
                                            ? 'SH CĐ'
                                            : 'Sát hạch'}
                                    </span>
                                  ) : (
                                    isWeekendOffWarn && (
                                      <AlertTriangle
                                        size={12}
                                        className="weekend-warn-icon no-print"
                                      />
                                    )
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              });
            })()}

            {/* Daily Day Headcount Summary Row */}
            <tr className="summary-strip-row no-print">
              <td colSpan={5} className="strip-label sticky-c1">
                Quân số đi làm ca ngày (07:00 – 17:00)
              </td>
              {(evaluation?.dailyDayActiveCounts || [0, 0, 0, 0, 0, 0, 0]).map((cnt, idx) => (
                <td key={idx} className={`strip-val ${idx >= 5 ? 'col-weekend-soft' : ''}`}>
                  {cnt} NV
                </td>
              ))}
            </tr>

            {/* === BLOCK 2 HEADER: CA TRỰC ĐÊM 17:00 - 06:30 === */}
            <tr className="night-divider-row">
              <th className="col-time sticky-c1 night-badge-th">
                <Moon size={13} className="no-print" /> Đêm
              </th>
              <th className="col-count sticky-c2 header-weekday">Số ca</th>
              <th className="col-nb sticky-c3 header-weekday no-print-col">Trực</th>
              <th className="col-leave sticky-c4 header-weekday no-print-col">—</th>
              <th className="col-name sticky-c5 header-weekday">GV/ NV</th>
              {DAY_NAMES.map((dayName, idx) => (
                <th
                  key={`night-h-${dayName}`}
                  className={`day-header ${idx >= 5 ? 'header-weekend' : 'header-weekday'}`}
                >
                  {dayName}
                </th>
              ))}
            </tr>

            {/* === BLOCK 2 ROWS === */}
            {filteredNightEmployees.map((emp, rowIdx) => {
              const sum = summaries[emp.id] || { nightWorked: 0 };
              const isFocused = focusedEmployeeId === emp.id;

              return (
                <tr
                  key={`night-${emp.id}`}
                  className={`${rowIdx % 2 === 1 ? 'row-alt' : ''} ${isFocused ? 'row-focused' : ''}`}
                >
                  {rowIdx === 0 && (
                    <td
                      rowSpan={filteredNightEmployees.length}
                      className="time-span-cell night-time-span sticky-c1"
                    >
                      <div className="time-span-inner">
                        <span>17:00</span>
                        <span className="time-line" />
                        <span>06:30</span>
                      </div>
                    </td>
                  )}

                  <td
                    className={`count-cell sticky-c2 ${sum.nightWorked === 7 ? 'count-full-week' : ''}`}
                  >
                    {sum.nightWorked}
                  </td>

                  <td className="nb-cell sticky-c3 no-print-col">
                    <span className="night-mini-tag">Đêm</span>
                  </td>

                  <td className="leave-cell sticky-c4 no-print-col">—</td>

                  <td
                    className="name-cell sticky-c5"
                    onClick={() => onEditEmployee(emp.id)}
                  >
                    {emp.fullName}
                  </td>

                  {DAY_NAMES.map((_, dayIdx) => {
                    const activeNight = getEffectiveNight(emp.id, dayIdx);
                    const isWeekend = dayIdx >= 5;
                    return (
                      <td
                        key={`n-${dayIdx}`}
                        className={`shift-cell night-cell ${
                          activeNight ? 'status-night-on' : 'status-night-off'
                        } ${isWeekend ? 'weekend-tint' : ''}`}
                        onMouseDown={(e) => handleNightMouseDown(e, emp, dayIdx)}
                        onMouseEnter={() => handleNightMouseEnter(emp, dayIdx)}
                        title={`${emp.fullName} • Trực đêm ${DAY_NAMES[dayIdx]} • Bấm hoặc kéo để bật/tắt`}
                      >
                        {activeNight ? emp.shortName : ''}
                      </td>
                    );
                  })}
                </tr>
              );
            })}

            {/* === SL TRỰC FOOTER ROW === */}
            <tr className="sl-truc-row">
              <td colSpan={2} className="sl-empty-left sticky-c1" />
              <td className="sl-empty-left no-print-col" />
              <td className="sl-empty-left no-print-col" />
              <td className="sl-label sticky-c5">
                <span>SL trực</span>
                <span className="sl-target-edit no-print" title="Mục tiêu SL trực mỗi đêm">
                  (MT:
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={nightTargetDraft}
                    onChange={(e) => setNightTargetDraft(e.target.value)}
                    onBlur={commitNightTarget}
                    onKeyDown={(e) => e.key === 'Enter' && commitNightTarget()}
                  />
                  )
                </span>
              </td>
              {(evaluation?.dailyNightCounts || [0, 0, 0, 0, 0, 0, 0]).map((cnt, idx) => {
                const target = meta?.nightShiftTarget ?? 2;
                const ok = cnt === target;
                const low = cnt < target;
                return (
                  <td
                    key={`sl-${idx}`}
                    className={`sl-val ${ok ? 'sl-ok' : low ? 'sl-low' : 'sl-high'}`}
                    title={`Thực tế ${cnt} / mục tiêu ${target} người trực đêm`}
                  >
                    {cnt}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Editable Weekly Notes Footer */}
      <div className="notes-bar">
        <label htmlFor="week-notes">- Ghi chú:</label>
        <input
          id="week-notes"
          type="text"
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          onBlur={commitNotes}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          placeholder="Nhập ghi chú tuần trực (nhấn Enter hoặc click ra ngoài để tự lưu)..."
        />
      </div>

      {/* Right-click quick cell status menu */}
      {contextMenu && (
        <div
          className="context-menu no-print"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ctx-title">
            {contextMenu.emp.fullName} — {DAY_NAMES[contextMenu.dayIndex]}
          </div>
          {getWorkLabelOptions(contextMenu.emp).map((opt) => (
            <button
              key={`work-${opt.label}`}
              type="button"
              onClick={() => applyContextStatus('WORK', opt.customLabel)}
            >
              <span className="dot dot-work" /> Đi làm ({opt.label})
            </button>
          ))}
          {contextMenu.emp.canDoDat && (
            <button type="button" onClick={() => applyContextStatus('DAT')}>
              <span className="dot dot-dat" /> Ca DAT (tính công)
            </button>
          )}
          <button type="button" onClick={() => applyContextStatus('OFF')}>
            <span className="dot dot-off" /> Nghỉ tuần (ô trống)
          </button>
          <button type="button" onClick={() => applyContextStatus('NB')}>
            <span className="dot dot-nb" /> Nghỉ bù (NB)
          </button>
          <button type="button" onClick={() => applyContextStatus('LEAVE')}>
            <span className="dot dot-leave" /> Nghỉ phép (P)
          </button>
          <div className="ctx-divider" />
          <button type="button" onClick={handleCustomLabelPrompt}>
            ✏️ Đổi nhãn hiển thị ô (VD: Diệp / Thúy)...
          </button>
        </div>
      )}
    </div>
  );
}
