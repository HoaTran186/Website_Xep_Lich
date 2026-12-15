import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ShieldAlert, Moon, Edit3, Link2, BoxSelect, X, Sparkles } from 'lucide-react';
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
  busy = false,
  onBatchCellChange,
  onMetaChange,
  onToggleExamDay,
  onEditEmployee,
  onRenameGroup,
  onAutoGenerateGroup,
  onUpdateEmployeeNb,
  onNotify,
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
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());

  // Drag-paint buffer for fluid rectangular multi-cell painting in one API save
  const dragRef = useRef({
    active: false,
    shiftType: null,
    mode: null,
    anchorRow: -1,
    anchorDay: -1,
    anchorEmpId: null,
    hasDragged: false,
    targetStatus: null,
    targetCustomLabel: null,
    sourceEmpId: null,
    pending: new Map()
  });
  // Multi-cell rectangular / additive drag selection state
  const selectDragRef = useRef({
    active: false,
    shiftType: null,
    anchorRow: -1,
    anchorDay: -1,
    baseKeys: new Set()
  });
  const lastAnchorRef = useRef({ shiftType: null, rowIdx: -1, dayIdx: -1 });
  const selectionShortcutsRef = useRef({ count: 0, clearSelection: () => {}, clearCells: () => {} });
  const [previewCells, setPreviewCells] = useState({});

  useEffect(() => {
    setNotesDraft(roster?.meta?.notes || '');
    setNightTargetDraft(String(roster?.meta?.nightShiftTarget ?? 2));
  }, [roster?.weekStart, roster?.meta?.notes, roster?.meta?.nightShiftTarget]);

  // Clear stale selection whenever switching weeks
  useEffect(() => {
    setSelectedKeys(new Set());
    lastAnchorRef.current = { shiftType: null, rowIdx: -1, dayIdx: -1 };
  }, [roster?.weekStart]);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  useEffect(() => {
    const handleMouseUp = () => {
      if (selectDragRef.current.active) {
        selectDragRef.current = {
          active: false,
          shiftType: null,
          anchorRow: -1,
          anchorDay: -1,
          baseKeys: new Set()
        };
      }
      if (!dragRef.current.active) return;
      const updates = Array.from(dragRef.current.pending.values());
      dragRef.current = {
        active: false,
        shiftType: null,
        mode: null,
        anchorRow: -1,
        anchorDay: -1,
        anchorEmpId: null,
        hasDragged: false,
        targetStatus: null,
        targetCustomLabel: null,
        sourceEmpId: null,
        pending: new Map()
      };
      if (updates.length > 0) {
        if (updates.length === 1) {
          const u = updates[0];
          setPreviewCells({
            [`${u.shiftType}:${u.employeeId}:${u.dayIndex}`]: {
              status: u.status,
              customLabel: u.customLabel ?? null
            }
          });
        }
        Promise.resolve(onBatchCellChange(updates)).finally(() => {
          if (!dragRef.current.active) {
            setPreviewCells({});
          }
        });
      } else {
        setPreviewCells({});
      }
    };
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
    return () => {
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
    };
  }, [onBatchCellChange]);

  // Keyboard shortcuts when cells are selected: Esc = deselect, Delete/Backspace = clear selected cells
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      if (e.key === 'Escape') {
        setContextMenu(null);
        if (selectionShortcutsRef.current.count > 0) {
          selectionShortcutsRef.current.clearSelection();
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectionShortcutsRef.current.count > 0) {
        e.preventDefault();
        selectionShortcutsRef.current.clearCells();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!roster) return null;

  const { dates, meta, dayGrid, nightGrid, nightLabels = {}, evaluation, constraints = [] } = roster;
  const summaries = evaluation?.employeeSummaries || {};
  const examDayTypes = meta?.examDayTypes || evaluation?.examDayTypes || {};
  const empById = new Map((roster.employees || []).map((e) => [e.id, e]));

  // Precompute visual day-table sections & flat visual row order for accurate rectangular drag-select
  const groupDefs = roster.groups?.length ? roster.groups : DEPARTMENT_GROUPS;
  const groupedSections = groupDefs
    .map((g) => ({
      group: g,
      members: filteredDayEmployees.filter(
        (e) => (e.departmentGroup || 'NV_VAN_PHONG') === g.code
      )
    }))
    .filter((sec) => sec.members.length > 0);
  const orderedDayEmployees = groupedSections.flatMap((sec) => sec.members);

  // Parse currently selected cells into DAY and NIGHT entries
  const selectedDayEntries = [];
  const selectedNightEntries = [];
  for (const key of selectedKeys) {
    const [shiftType, empIdStr, dayIdxStr] = key.split(':');
    const emp = empById.get(Number(empIdStr));
    const dayIndex = Number(dayIdxStr);
    if (!emp || !Number.isInteger(dayIndex)) continue;
    if (shiftType === 'DAY') {
      selectedDayEntries.push({ key, emp, dayIndex });
    } else if (shiftType === 'NIGHT') {
      selectedNightEntries.push({ key, emp, dayIndex });
    }
  }
  const totalSelectedCount = selectedDayEntries.length + selectedNightEntries.length;
  const selectedDatAllowedCount = selectedDayEntries.filter((x) => x.emp.canDoDat).length;
  const selectedUniqueDayEmpIds = new Set(selectedDayEntries.map((x) => x.emp.id));
  const singleSelectedDayEmp =
    selectedUniqueDayEmpIds.size === 1 ? selectedDayEntries[0].emp : null;
  const singleEmpWorkVariants = singleSelectedDayEmp
    ? getWorkLabelOptions(singleSelectedDayEmp)
    : [];

  const clearSelection = () => {
    setSelectedKeys(new Set());
  };

  const buildRectSelection = (shiftType, rowsList, r1, d1, r2, d2, baseSet = new Set()) => {
    const next = new Set(baseSet);
    const minR = Math.max(0, Math.min(r1, r2));
    const maxR = Math.min(rowsList.length - 1, Math.max(r1, r2));
    const minD = Math.max(0, Math.min(d1, d2));
    const maxD = Math.min(6, Math.max(d1, d2));
    for (let r = minR; r <= maxR; r++) {
      const emp = rowsList[r];
      if (!emp) continue;
      for (let d = minD; d <= maxD; d++) {
        next.add(`${shiftType}:${emp.id}:${d}`);
      }
    }
    return next;
  };

  const applyBulkDayAction = (status, customLabel = null, explicitEntries = null) => {
    const entries = explicitEntries || selectedDayEntries;
    if (entries.length === 0) return;

    if (status === 'DAT') {
      const allowed = entries.filter((x) => x.emp.canDoDat);
      const skipped = entries.length - allowed.length;
      if (allowed.length === 0) {
        onBlockedAction?.('Các ô đang chọn đều thuộc nhóm văn phòng / không có lựa chọn chạy DAT.');
        return;
      }
      onBatchCellChange(
        allowed.map((x) => ({
          employeeId: x.emp.id,
          dayIndex: x.dayIndex,
          shiftType: 'DAY',
          status: 'DAT',
          customLabel: null
        }))
      );
      if (!explicitEntries) clearSelection();
      if (skipped > 0) {
        onNotify?.('ok', `Đã xếp DAT cho ${allowed.length} ô (bỏ qua ${skipped} ô thuộc nhóm không chạy DAT).`);
      } else {
        onNotify?.('ok', `Đã xếp DAT cho ${allowed.length} ô.`);
      }
      return;
    }

    onBatchCellChange(
      entries.map((x) => ({
        employeeId: x.emp.id,
        dayIndex: x.dayIndex,
        shiftType: 'DAY',
        status,
        customLabel: status === 'WORK' ? customLabel : null
      }))
    );
    if (!explicitEntries) clearSelection();
    const labelMap = {
      WORK: customLabel ? `Đi làm (${customLabel})` : 'Đi làm',
      OFF: 'Nghỉ tuần (ô trống)',
      NB: 'Nghỉ bù (NB)',
      LEAVE: 'Nghỉ phép (P)'
    };
    onNotify?.('ok', `Đã áp dụng "${labelMap[status] || status}" cho ${entries.length} ô ca ngày.`);
  };

  const applyBulkNightAction = (status, explicitEntries = null, customLabel = null) => {
    const entries = explicitEntries || selectedNightEntries;
    if (entries.length === 0) return;
    onBatchCellChange(
      entries.map((x) => ({
        employeeId: x.emp.id,
        dayIndex: x.dayIndex,
        shiftType: 'NIGHT',
        status,
        customLabel: status === 'NIGHT' ? customLabel : null
      }))
    );
    if (!explicitEntries) clearSelection();
    onNotify?.(
      'ok',
      status === 'NIGHT'
        ? customLabel
          ? `Đã đặt nhãn ca đêm "${customLabel}" cho ${entries.length} ô.`
          : `Đã bật trực đêm cho ${entries.length} ô.`
        : `Đã tắt trực đêm cho ${entries.length} ô.`
    );
  };

  const handleBulkNightCustomLabelPrompt = (explicitEntries = null) => {
    const entries = explicitEntries || selectedNightEntries;
    if (entries.length === 0) return;
    const defaultVal =
      entries.length === 1
        ? nightLabels?.[entries[0].emp.id]?.[entries[0].dayIndex] || `${entries[0].emp.shortName} (đến 21g)`
        : '';
    const promptMsg =
      entries.length === 1
        ? `Nhập nhãn hiển thị ca đêm cho ${entries[0].emp.fullName} (${DAY_NAMES[entries[0].dayIndex]}), VD: "${entries[0].emp.shortName} (đến 21g)" (để trống để dùng tên ngắn mặc định):`
        : `Nhập nhãn hiển thị ca đêm cho ${entries.length} ô đã chọn (VD: Lộc (đến 21g); để trống để dùng mặc định):`;
    const val = window.prompt(promptMsg, defaultVal);
    if (val === null) return;
    applyBulkNightAction('NIGHT', explicitEntries, val.trim() || null);
  };

  const clearSelectedCellsViaShortcut = () => {
    const updates = [];
    for (const x of selectedDayEntries) {
      updates.push({
        employeeId: x.emp.id,
        dayIndex: x.dayIndex,
        shiftType: 'DAY',
        status: 'OFF',
        customLabel: null
      });
    }
    for (const x of selectedNightEntries) {
      updates.push({
        employeeId: x.emp.id,
        dayIndex: x.dayIndex,
        shiftType: 'NIGHT',
        status: 'NONE',
        customLabel: null
      });
    }
    if (updates.length > 0) {
      onBatchCellChange(updates);
      clearSelection();
      onNotify?.('ok', `Đã xóa trạng thái của ${updates.length} ô đã chọn.`);
    }
  };

  const handleBulkCustomLabelPrompt = (explicitEntries = null) => {
    const entries = explicitEntries || selectedDayEntries;
    if (entries.length === 0) return;
    const defaultVal =
      entries.length === 1
        ? getEffectiveDayCell(entries[0].emp.id, entries[0].dayIndex).customLabel ||
          entries[0].emp.shortName
        : singleSelectedDayEmp?.shortName || '';
    const promptMsg =
      entries.length === 1
        ? `Nhập nhãn hiển thị riêng cho ${entries[0].emp.fullName} (${DAY_NAMES[entries[0].dayIndex]}), để trống để dùng mặc định "${entries[0].emp.shortName}":`
        : `Nhập nhãn hiển thị riêng cho ${entries.length} ô đã chọn (VD: Diệp hoặc Thúy; để trống để dùng tên ngắn mặc định):`;
    const val = window.prompt(promptMsg, defaultVal);
    if (val === null) return;
    applyBulkDayAction('WORK', val.trim() || null, explicitEntries);
  };

  selectionShortcutsRef.current = {
    count: totalSelectedCount,
    clearSelection,
    clearCells: clearSelectedCellsViaShortcut
  };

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

  const getEffectiveNightLabel = (emp, dayIndex) => {
    const key = `NIGHT:${emp.id}:${dayIndex}`;
    if (previewCells[key] !== undefined) {
      return previewCells[key].customLabel || emp.shortName;
    }
    return nightLabels?.[emp.id]?.[dayIndex] || emp.shortName;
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

  const stageRectDayDrag = (
    r1,
    d1,
    r2,
    d2,
    status,
    sourceEmpId = null,
    sourceCustomLabel = null
  ) => {
    const minR = Math.max(0, Math.min(r1, r2));
    const maxR = Math.min(orderedDayEmployees.length - 1, Math.max(r1, r2));
    const minD = Math.max(0, Math.min(d1, d2));
    const maxD = Math.min(6, Math.max(d1, d2));
    const nextPending = new Map();
    const nextPreview = {};
    for (let r = minR; r <= maxR; r++) {
      const rowEmp = orderedDayEmployees[r];
      if (!rowEmp) continue;
      if (status === 'DAT' && !rowEmp.canDoDat) continue;
      const customLabel =
        status === 'WORK' && rowEmp.id === sourceEmpId ? sourceCustomLabel : null;
      for (let d = minD; d <= maxD; d++) {
        const key = `DAY:${rowEmp.id}:${d}`;
        nextPending.set(key, {
          employeeId: rowEmp.id,
          dayIndex: d,
          shiftType: 'DAY',
          status,
          customLabel
        });
        nextPreview[key] = { status, customLabel };
      }
    }
    dragRef.current.pending = nextPending;
    setPreviewCells(nextPreview);
  };

  const stageRectNightDrag = (r1, d1, r2, d2, status) => {
    const minR = Math.max(0, Math.min(r1, r2));
    const maxR = Math.min(filteredNightEmployees.length - 1, Math.max(r1, r2));
    const minD = Math.max(0, Math.min(d1, d2));
    const maxD = Math.min(6, Math.max(d1, d2));
    const nextPending = new Map();
    const nextPreview = {};
    for (let r = minR; r <= maxR; r++) {
      const rowEmp = filteredNightEmployees[r];
      if (!rowEmp) continue;
      for (let d = minD; d <= maxD; d++) {
        const key = `NIGHT:${rowEmp.id}:${d}`;
        nextPending.set(key, {
          employeeId: rowEmp.id,
          dayIndex: d,
          shiftType: 'NIGHT',
          status,
          customLabel: null
        });
        nextPreview[key] = { status, customLabel: null };
      }
    }
    dragRef.current.pending = nextPending;
    setPreviewCells(nextPreview);
  };

  const handleDayMouseDown = (e, emp, dayIndex, visualRowIdx) => {
    if (e.button !== 0) return; // Left click only
    e.preventDefault();
    setContextMenu(null);

    const isSelectGesture = brushMode === 'SELECT' || e.ctrlKey || e.metaKey || e.shiftKey;
    if (isSelectGesture) {
      const key = `DAY:${emp.id}:${dayIndex}`;
      const isAdditive = e.ctrlKey || e.metaKey;
      if (
        e.shiftKey &&
        lastAnchorRef.current.shiftType === 'DAY' &&
        lastAnchorRef.current.rowIdx >= 0
      ) {
        const base = isAdditive ? new Set(selectedKeys) : new Set();
        const next = buildRectSelection(
          'DAY',
          orderedDayEmployees,
          lastAnchorRef.current.rowIdx,
          lastAnchorRef.current.dayIdx,
          visualRowIdx,
          dayIndex,
          base
        );
        setSelectedKeys(next);
        selectDragRef.current = {
          active: true,
          shiftType: 'DAY',
          anchorRow: lastAnchorRef.current.rowIdx,
          anchorDay: lastAnchorRef.current.dayIdx,
          baseKeys: base
        };
        return;
      }

      if (isAdditive) {
        const next = new Set(selectedKeys);
        if (next.has(key)) {
          next.delete(key);
          setSelectedKeys(next);
          lastAnchorRef.current = { shiftType: 'DAY', rowIdx: visualRowIdx, dayIdx: dayIndex };
          return;
        }
        next.add(key);
        setSelectedKeys(next);
        selectDragRef.current = {
          active: true,
          shiftType: 'DAY',
          anchorRow: visualRowIdx,
          anchorDay: dayIndex,
          baseKeys: new Set(selectedKeys)
        };
        lastAnchorRef.current = { shiftType: 'DAY', rowIdx: visualRowIdx, dayIdx: dayIndex };
        return;
      }

      // Plain click/drag in SELECT mode starts a fresh rectangular selection
      setSelectedKeys(new Set([key]));
      selectDragRef.current = {
        active: true,
        shiftType: 'DAY',
        anchorRow: visualRowIdx,
        anchorDay: dayIndex,
        baseKeys: new Set()
      };
      lastAnchorRef.current = { shiftType: 'DAY', rowIdx: visualRowIdx, dayIdx: dayIndex };
      return;
    }

    if (selectedKeys.size > 0) {
      clearSelection();
    }

    if (brushMode === 'DAT' && !emp.canDoDat) {
      onBlockedAction?.(`"${emp.fullName}" thuộc nhóm văn phòng nên không có lựa chọn chạy DAT.`);
      return;
    }
    const current = getEffectiveDayCell(emp.id, dayIndex);
    if (brushMode === 'CYCLE') {
      const clickTarget = nextDayCell(current, emp);
      // Excel-style smart drag:
      // - Dragging from an empty cell (OFF) fills WORK across the whole dragged rectangle
      // - Dragging from an existing status (WORK, DAT, NB, LEAVE) copies/extends that status across the dragged rectangle
      // - Single clicking without dragging cycles the cell normally (OFF -> WORK -> [DAT] -> NB -> P -> OFF)
      const dragStatus = current.status === 'OFF' ? 'WORK' : current.status;
      const dragCustomLabel =
        current.status === 'WORK' ? (current.customLabel ?? null) : null;

      const clickKey = `DAY:${emp.id}:${dayIndex}`;
      const initialPending = new Map([
        [
          clickKey,
          {
            employeeId: emp.id,
            dayIndex,
            shiftType: 'DAY',
            status: clickTarget.status,
            customLabel: clickTarget.customLabel ?? null
          }
        ]
      ]);

      dragRef.current = {
        active: true,
        shiftType: 'DAY',
        mode: 'CYCLE',
        anchorRow: visualRowIdx,
        anchorDay: dayIndex,
        anchorEmpId: emp.id,
        hasDragged: false,
        targetStatus: dragStatus,
        targetCustomLabel: dragCustomLabel,
        sourceEmpId: emp.id,
        pending: initialPending
      };

      if (current.status === 'OFF') {
        setPreviewCells({
          [clickKey]: { status: clickTarget.status, customLabel: clickTarget.customLabel ?? null }
        });
      }
      return;
    }

    const target =
      brushMode === 'WORK'
        ? nextWorkVariant(current, emp)
        : { status: brushMode, customLabel: null };

    dragRef.current = {
      active: true,
      shiftType: 'DAY',
      mode: 'BRUSH',
      anchorRow: visualRowIdx,
      anchorDay: dayIndex,
      anchorEmpId: emp.id,
      hasDragged: false,
      targetStatus: target.status,
      targetCustomLabel: target.customLabel ?? null,
      sourceEmpId: emp.id,
      pending: new Map()
    };
    stageCell(emp.id, dayIndex, 'DAY', target.status, target.customLabel);
  };

  const handleDayMouseEnter = (emp, dayIndex, visualRowIdx) => {
    if (selectDragRef.current.active && selectDragRef.current.shiftType === 'DAY') {
      const next = buildRectSelection(
        'DAY',
        orderedDayEmployees,
        selectDragRef.current.anchorRow,
        selectDragRef.current.anchorDay,
        visualRowIdx,
        dayIndex,
        selectDragRef.current.baseKeys
      );
      setSelectedKeys(next);
      return;
    }
    if (!dragRef.current.active || dragRef.current.shiftType !== 'DAY') return;
    if (brushMode === 'SELECT') return;
    if (
      !dragRef.current.hasDragged &&
      emp.id === dragRef.current.anchorEmpId &&
      dayIndex === dragRef.current.anchorDay
    ) {
      return;
    }
    dragRef.current.hasDragged = true;
    stageRectDayDrag(
      dragRef.current.anchorRow,
      dragRef.current.anchorDay,
      visualRowIdx,
      dayIndex,
      dragRef.current.targetStatus,
      dragRef.current.sourceEmpId,
      dragRef.current.targetCustomLabel
    );
  };

  const handleDayContextMenu = (e, emp, dayIndex) => {
    e.preventDefault();
    const key = `DAY:${emp.id}:${dayIndex}`;
    const isBulkTarget = selectedKeys.has(key) && selectedDayEntries.length > 1;
    const current = getEffectiveDayCell(emp.id, dayIndex);
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 230),
      y: Math.min(e.clientY, window.innerHeight - 280),
      shiftType: 'DAY',
      isBulkTarget,
      emp,
      dayIndex,
      current
    });
  };

  const handleNightMouseDown = (e, emp, dayIndex, visualRowIdx) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setContextMenu(null);

    const isSelectGesture = brushMode === 'SELECT' || e.ctrlKey || e.metaKey || e.shiftKey;
    if (isSelectGesture) {
      const key = `NIGHT:${emp.id}:${dayIndex}`;
      const isAdditive = e.ctrlKey || e.metaKey;
      if (
        e.shiftKey &&
        lastAnchorRef.current.shiftType === 'NIGHT' &&
        lastAnchorRef.current.rowIdx >= 0
      ) {
        const base = isAdditive ? new Set(selectedKeys) : new Set();
        const next = buildRectSelection(
          'NIGHT',
          filteredNightEmployees,
          lastAnchorRef.current.rowIdx,
          lastAnchorRef.current.dayIdx,
          visualRowIdx,
          dayIndex,
          base
        );
        setSelectedKeys(next);
        selectDragRef.current = {
          active: true,
          shiftType: 'NIGHT',
          anchorRow: lastAnchorRef.current.rowIdx,
          anchorDay: lastAnchorRef.current.dayIdx,
          baseKeys: base
        };
        return;
      }

      if (isAdditive) {
        const next = new Set(selectedKeys);
        if (next.has(key)) {
          next.delete(key);
          setSelectedKeys(next);
          lastAnchorRef.current = { shiftType: 'NIGHT', rowIdx: visualRowIdx, dayIdx: dayIndex };
          return;
        }
        next.add(key);
        setSelectedKeys(next);
        selectDragRef.current = {
          active: true,
          shiftType: 'NIGHT',
          anchorRow: visualRowIdx,
          anchorDay: dayIndex,
          baseKeys: new Set(selectedKeys)
        };
        lastAnchorRef.current = { shiftType: 'NIGHT', rowIdx: visualRowIdx, dayIdx: dayIndex };
        return;
      }

      setSelectedKeys(new Set([key]));
      selectDragRef.current = {
        active: true,
        shiftType: 'NIGHT',
        anchorRow: visualRowIdx,
        anchorDay: dayIndex,
        baseKeys: new Set()
      };
      lastAnchorRef.current = { shiftType: 'NIGHT', rowIdx: visualRowIdx, dayIdx: dayIndex };
      return;
    }

    if (selectedKeys.size > 0) {
      clearSelection();
    }

    const isCurrentlyNight = getEffectiveNight(emp.id, dayIndex);
    const targetStatus = isCurrentlyNight ? 'NONE' : 'NIGHT';
    dragRef.current = {
      active: true,
      shiftType: 'NIGHT',
      mode: 'NIGHT',
      anchorRow: visualRowIdx,
      anchorDay: dayIndex,
      anchorEmpId: emp.id,
      hasDragged: false,
      targetStatus,
      targetCustomLabel: null,
      sourceEmpId: emp.id,
      pending: new Map()
    };
    stageCell(emp.id, dayIndex, 'NIGHT', targetStatus, null);
  };

  const handleNightMouseEnter = (emp, dayIndex, visualRowIdx) => {
    if (selectDragRef.current.active && selectDragRef.current.shiftType === 'NIGHT') {
      const next = buildRectSelection(
        'NIGHT',
        filteredNightEmployees,
        selectDragRef.current.anchorRow,
        selectDragRef.current.anchorDay,
        visualRowIdx,
        dayIndex,
        selectDragRef.current.baseKeys
      );
      setSelectedKeys(next);
      return;
    }
    if (!dragRef.current.active || dragRef.current.shiftType !== 'NIGHT') return;
    dragRef.current.hasDragged = true;
    stageRectNightDrag(
      dragRef.current.anchorRow,
      dragRef.current.anchorDay,
      visualRowIdx,
      dayIndex,
      dragRef.current.targetStatus
    );
  };

  const handleNightContextMenu = (e, emp, dayIndex) => {
    e.preventDefault();
    const key = `NIGHT:${emp.id}:${dayIndex}`;
    const isBulkTarget = selectedKeys.has(key) && selectedNightEntries.length > 1;
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 220),
      y: Math.min(e.clientY, window.innerHeight - 160),
      shiftType: 'NIGHT',
      isBulkTarget,
      emp,
      dayIndex
    });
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
    const { shiftType, isBulkTarget, emp, dayIndex } = contextMenu;
    setContextMenu(null);
    if (shiftType === 'NIGHT') {
      if (isBulkTarget) {
        applyBulkNightAction(status);
      } else {
        onBatchCellChange([{ employeeId: emp.id, dayIndex, shiftType: 'NIGHT', status, customLabel: null }]);
      }
      return;
    }
    if (isBulkTarget) {
      applyBulkDayAction(status, customLabel);
    } else {
      onBatchCellChange([
        { employeeId: emp.id, dayIndex, shiftType: 'DAY', status, customLabel }
      ]);
    }
  };

  const handleCustomLabelPrompt = () => {
    if (!contextMenu) return;
    const { isBulkTarget, emp, dayIndex } = contextMenu;
    setContextMenu(null);
    if (isBulkTarget) {
      handleBulkCustomLabelPrompt();
    } else {
      handleBulkCustomLabelPrompt([{ key: `DAY:${emp.id}:${dayIndex}`, emp, dayIndex }]);
    }
  };

  return (
    <div className="roster-card">
      <div className="print-only-header">
        <h2>
          LỊCH TRỰC TUẦN ({shortDate(dates[0])} – {shortDate(dates[6])})
        </h2>
      </div>

      <div className="table-scroll">
        <table
          className={`roster-table ${brushMode === 'SELECT' ? 'select-mode' : ''}`}
          onDragStart={(e) => e.preventDefault()}
        >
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
                                    : 'Sát hạch (tự động full Nhóm 1 + Nhóm 2 + Nhóm 3 + Diệp/Thúy cả ngày trước; phần còn lại Nhóm 4 không bắt buộc) • Bấm để sửa nhãn'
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
                              title={`Đặt ${dayName} là Sát hạch (SH ST) — full Nhóm 1–3 + Diệp/Thúy cả ngày trước (phần còn lại Nhóm 4 không bắt buộc)`}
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
                      <td className="group-header-cell sticky-c5" title={`${sec.group.label} • Bấm tên để đổi tên nhóm`}>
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
                          <div className="group-header-flex">
                            <button
                              type="button"
                              className="group-name-btn"
                              onClick={() => startEditGroup(sec.group)}
                              title="Bấm để đổi tên nhóm"
                            >
                              <strong>{sec.group.shortLabel}</strong>
                              <Edit3 size={12} className="group-edit-icon no-print" />
                            </button>
                            {onAutoGenerateGroup && sec.group.code === 'NV_VAN_PHONG' && (
                              <button
                                type="button"
                                className="group-auto-btn no-print"
                                disabled={busy}
                                onClick={() => onAutoGenerateGroup(sec.group)}
                                title={`Tự động xếp lịch riêng cho Nhóm ${sec.group.order} (${sec.group.shortLabel}) theo toàn bộ ràng buộc, giữ nguyên các nhóm khác & ca đêm`}
                              >
                                <Sparkles size={11} /> Tự xếp
                              </button>
                            )}
                          </div>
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

                          <td
                            className="nb-cell nb-cell-editable sticky-c3 no-print-col"
                            onClick={() => {
                              if (!onUpdateEmployeeNb) return;
                              const curInit = Number(emp.initialNbBalance ?? 0);
                              const val = window.prompt(
                                `Nhập số ngày Nghỉ bù (NB) tồn ban đầu cho ${emp.fullName} (từ -30 đến 60):`,
                                String(curInit)
                              );
                              if (val === null) return;
                              const num = Number(val.trim());
                              if (!Number.isInteger(num) || num < -30 || num > 60) {
                                onBlockedAction?.('Số ngày Nghỉ bù (NB) phải là số nguyên từ -30 đến 60.');
                                return;
                              }
                              if (num !== curInit) {
                                onUpdateEmployeeNb(emp, num);
                              }
                            }}
                            title={`Bấm để thêm/sửa Quỹ NB tồn ban đầu (hiện tại: ${emp.initialNbBalance ?? 0}) • Đầu tuần: ${sum.openingNb} | Tích: +${sum.earnedNb} | Dùng: -${sum.usedNb} | Cuối tuần: ${sum.closingNb}`}
                          >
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

                            const isCellSelected = selectedKeys.has(`DAY:${emp.id}:${dayIdx}`);
                            const isCellDragPreview = Boolean(previewCells[`DAY:${emp.id}:${dayIdx}`]);

                            return (
                              <td
                                key={dayIdx}
                                className={`shift-cell status-${cell.status.toLowerCase()} ${
                                  isWeekend ? 'weekend-tint' : ''
                                } ${isWeekendOffWarn || isExamOffWarn ? 'weekend-off-warn' : ''} ${
                                  hasPairConflict ? 'pair-conflict-cell' : ''
                                } ${isOverLeaveCell && !hasPairConflict ? 'leave-exceeded-cell' : ''} ${
                                  isDatBlocked ? 'dat-blocked-cell' : ''
                                } ${isCellSelected ? 'cell-selected' : ''} ${
                                  isCellDragPreview ? 'cell-drag-preview' : ''
                                }`}
                                onMouseDown={(e) => handleDayMouseDown(e, emp, dayIdx, rowIdx)}
                                onMouseEnter={() => handleDayMouseEnter(emp, dayIdx, rowIdx)}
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
                                            : `${emp.fullName} • ${DAY_NAMES[dayIdx]} • Bấm để đổi hoặc giữ chuột kéo để tô nhiều ô • Giữ Ctrl/Shift hoặc chọn chế độ "Chọn nhiều ô" để chọn hàng loạt`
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
                    const isNightSelected = selectedKeys.has(`NIGHT:${emp.id}:${dayIdx}`);
                    const isNightDragPreview = Boolean(previewCells[`NIGHT:${emp.id}:${dayIdx}`]);
                    return (
                      <td
                        key={`n-${dayIdx}`}
                        className={`shift-cell night-cell ${
                          activeNight ? 'status-night-on' : 'status-night-off'
                        } ${isWeekend ? 'weekend-tint' : ''} ${
                          isNightSelected ? 'cell-selected' : ''
                        } ${isNightDragPreview ? 'cell-drag-preview' : ''}`}
                        onMouseDown={(e) => handleNightMouseDown(e, emp, dayIdx, rowIdx)}
                        onMouseEnter={() => handleNightMouseEnter(emp, dayIdx, rowIdx)}
                        onContextMenu={(e) => handleNightContextMenu(e, emp, dayIdx)}
                        title={`${emp.fullName} • Trực đêm ${DAY_NAMES[dayIdx]} • Bấm/kéo bật tắt • Chuột phải để đổi nhãn (VD: Lộc (đến 21g))`}
                      >
                        {activeNight ? getEffectiveNightLabel(emp, dayIdx) : ''}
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

      {/* Floating Bulk Action Bar when >= 1 cell is selected */}
      {totalSelectedCount > 0 && (
        <div
          className="bulk-action-bar no-print"
          role="region"
          aria-label="Tác vụ cho nhiều ô đã chọn"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bulk-count-chip">
            <BoxSelect size={15} />
            <span>
              Đã chọn <strong>{totalSelectedCount}</strong> ô
              {selectedDayEntries.length > 0 && selectedNightEntries.length > 0
                ? ` (${selectedDayEntries.length} ngày, ${selectedNightEntries.length} đêm)`
                : selectedNightEntries.length > 0
                  ? ' (Ca đêm)'
                  : ' (Ca ngày)'}
            </span>
          </div>

          <div className="bulk-actions-group">
            {selectedDayEntries.length > 0 && (
              <>
                <button
                  type="button"
                  className="bulk-btn bulk-btn-work"
                  onClick={() => applyBulkDayAction('WORK', null)}
                  title="Điền tên GV/NV đi làm cho tất cả ô ca ngày đã chọn"
                >
                  <span className="dot dot-work" /> Đi làm
                </button>
                {singleEmpWorkVariants.length > 1 &&
                  singleEmpWorkVariants
                    .filter((opt) => opt.customLabel !== null)
                    .map((opt) => (
                      <button
                        key={`bulk-var-${opt.label}`}
                        type="button"
                        className="bulk-btn bulk-btn-work"
                        onClick={() => applyBulkDayAction('WORK', opt.customLabel)}
                        title={`Điền "${opt.label}" cho ${selectedDayEntries.length} ô đã chọn`}
                      >
                        {opt.label}
                      </button>
                    ))}
                <button
                  type="button"
                  className="bulk-btn bulk-btn-dat"
                  disabled={selectedDatAllowedCount === 0}
                  onClick={() => applyBulkDayAction('DAT')}
                  title={
                    selectedDatAllowedCount === 0
                      ? 'Các ô đang chọn đều thuộc nhóm không có lựa chọn DAT'
                      : selectedDatAllowedCount < selectedDayEntries.length
                        ? `Áp dụng DAT cho ${selectedDatAllowedCount}/${selectedDayEntries.length} ô đủ điều kiện`
                        : 'Xếp ca DAT cho tất cả ô đã chọn'
                  }
                >
                  <span className="dot dot-dat" /> DAT
                </button>
                <button
                  type="button"
                  className="bulk-btn bulk-btn-off"
                  onClick={() => applyBulkDayAction('OFF')}
                  title="Xóa thành ô trống (Nghỉ tuần) • Phím tắt: Delete"
                >
                  <span className="dot dot-off" /> Nghỉ tuần
                </button>
                <button
                  type="button"
                  className="bulk-btn bulk-btn-nb"
                  onClick={() => applyBulkDayAction('NB')}
                  title="Đặt Nghỉ bù (NB) cho tất cả ô ca ngày đã chọn"
                >
                  <span className="dot dot-nb" /> NB
                </button>
                <button
                  type="button"
                  className="bulk-btn bulk-btn-leave"
                  onClick={() => applyBulkDayAction('LEAVE')}
                  title="Đặt Nghỉ phép (P) cho tất cả ô ca ngày đã chọn"
                >
                  <span className="dot dot-leave" /> Phép (P)
                </button>
                <button
                  type="button"
                  className="bulk-btn"
                  onClick={() => handleBulkCustomLabelPrompt()}
                  title="Nhập nhãn hiển thị tùy chỉnh cho các ô ca ngày đã chọn"
                >
                  ✏️ Nhãn...
                </button>
              </>
            )}

            {selectedNightEntries.length > 0 && (
              <>
                {selectedDayEntries.length > 0 && <span className="bulk-divider" />}
                <button
                  type="button"
                  className="bulk-btn bulk-btn-night"
                  onClick={() => applyBulkNightAction('NIGHT')}
                  title="Bật trực đêm cho tất cả ô ca đêm đã chọn"
                >
                  <Moon size={13} /> Bật trực đêm
                </button>
                <button
                  type="button"
                  className="bulk-btn bulk-btn-off"
                  onClick={() => applyBulkNightAction('NONE')}
                  title="Tắt trực đêm cho tất cả ô ca đêm đã chọn • Phím tắt: Delete"
                >
                  Tắt trực đêm
                </button>
                <button
                  type="button"
                  className="bulk-btn"
                  onClick={() => handleBulkNightCustomLabelPrompt()}
                  title="Đặt nhãn giờ trực đêm (VD: Lộc (đến 21g))"
                >
                  ✏️ Nhãn đêm...
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className="bulk-clear-btn"
            onClick={clearSelection}
            title="Bỏ chọn (Esc)"
          >
            <X size={14} /> Bỏ chọn
          </button>
        </div>
      )}

      {/* Right-click quick cell status menu (works for 1 cell or multi-cell selection) */}
      {contextMenu && (
        <div
          className="context-menu no-print"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.shiftType === 'NIGHT' ? (
            <>
              <div className="ctx-title">
                {contextMenu.isBulkTarget
                  ? `Áp dụng cho ${selectedNightEntries.length} ô ca đêm`
                  : `${contextMenu.emp.fullName} — Đêm ${DAY_NAMES[contextMenu.dayIndex]}`}
              </div>
              <button type="button" onClick={() => applyContextStatus('NIGHT')}>
                <Moon size={13} /> Bật trực đêm
              </button>
              <button type="button" onClick={() => applyContextStatus('NONE')}>
                <span className="dot dot-off" /> Tắt trực đêm (ô trống)
              </button>
              <div className="ctx-divider" />
              <button
                type="button"
                onClick={() => {
                  const { isBulkTarget, emp, dayIndex } = contextMenu;
                  setContextMenu(null);
                  if (isBulkTarget) {
                    handleBulkNightCustomLabelPrompt();
                  } else {
                    handleBulkNightCustomLabelPrompt([
                      { key: `NIGHT:${emp.id}:${dayIndex}`, emp, dayIndex }
                    ]);
                  }
                }}
              >
                ✏️ Đổi nhãn ca đêm (VD: Lộc (đến 21g))...
              </button>
            </>
          ) : (
            <>
              <div className="ctx-title">
                {contextMenu.isBulkTarget
                  ? `Áp dụng cho ${selectedDayEntries.length} ô đã chọn`
                  : `${contextMenu.emp.fullName} — ${DAY_NAMES[contextMenu.dayIndex]}`}
              </div>
              {contextMenu.isBulkTarget ? (
                <>
                  <button type="button" onClick={() => applyContextStatus('WORK', null)}>
                    <span className="dot dot-work" /> Đi làm (tên GV/NV)
                  </button>
                  {singleEmpWorkVariants.length > 1 &&
                    singleEmpWorkVariants
                      .filter((opt) => opt.customLabel !== null)
                      .map((opt) => (
                        <button
                          key={`ctx-bulk-${opt.label}`}
                          type="button"
                          onClick={() => applyContextStatus('WORK', opt.customLabel)}
                        >
                          <span className="dot dot-work" /> Đi làm ({opt.label})
                        </button>
                      ))}
                  {selectedDatAllowedCount > 0 && (
                    <button type="button" onClick={() => applyContextStatus('DAT')}>
                      <span className="dot dot-dat" /> Ca DAT ({selectedDatAllowedCount} ô đủ ĐK)
                    </button>
                  )}
                </>
              ) : (
                <>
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
                </>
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
                ✏️ Đổi nhãn hiển thị (VD: Diệp / Thúy)...
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
