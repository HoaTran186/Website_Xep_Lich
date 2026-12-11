import {
  DAY_NAMES_VI,
  WEEKEND_DAY_INDICES,
  VALID_EXAM_TYPES,
  getEmployeeEventRequirementOnDay
} from './week-utils.js';

const OFF_STATUSES = new Set(['OFF', 'NB', 'LEAVE']);
export const DEFAULT_ANNUAL_LEAVE_QUOTA = 13;

export function isOffStatus(status) {
  return OFF_STATUSES.has(status);
}

export function formatSummaryLabel({ dayWorked, nbCount, leaveCount }) {
  const parts = [String(dayWorked)];
  if (nbCount > 0) parts.push(`${nbCount}NB`);
  if (leaveCount > 0) parts.push(`${leaveCount} P`);
  return parts.join(' + ');
}

/**
 * Pure domain evaluator for a single week roster.
 *
 * @param {object} params
 * @param {Array} params.employees Active employees displayed in the week
 * @param {object} params.dayGrid Map[employeeId][dayIndex] -> { status, customLabel }
 * @param {object} params.nightGrid Map[employeeId][dayIndex] -> boolean
 * @param {object} params.openingNbByEmployee Map[employeeId] -> integer opening NB balance before this week
 * @param {number} params.nightShiftTarget Target night headcount per day (default 2)
 * @param {Array} params.constraints Active NO_SAME_DAY_OFF pair constraints
 * @param {object} params.annualLeaveOtherWeeksByEmployee Map[employeeId] -> integer LEAVE days in other weeks of leaveYear
 * @param {number} params.leaveYear Calendar year being evaluated (e.g. 2026)
 * @param {Array<string>} params.weekDates Optional 7 ISO date strings for cross-year exact day attribution
 */
export function evaluateWeek({
  employees,
  dayGrid,
  nightGrid,
  openingNbByEmployee = {},
  nightShiftTarget = 2,
  constraints = [],
  annualLeaveOtherWeeksByEmployee = {},
  leaveYear = null,
  weekDates = null,
  examDays = [],
  examDayTypes = null
}) {
  // Normalize examDayTypes map { "0".."6": "FULL" | "COLLEGE" | "KTM" }
  const normalizedExamTypes = {};
  if (examDayTypes && typeof examDayTypes === 'object') {
    for (const [k, v] of Object.entries(examDayTypes)) {
      if (VALID_EXAM_TYPES.has(v)) normalizedExamTypes[String(k)] = v;
    }
  } else {
    for (const d of examDays) {
      normalizedExamTypes[String(d)] = 'FULL';
    }
  }
  const resolvedYear =
    leaveYear ??
    (Array.isArray(weekDates) && weekDates[0]
      ? Number(String(weekDates[0]).slice(0, 4))
      : new Date().getUTCFullYear());

  const employeeSummaries = {};
  const empById = new Map();
  const dailyDayActiveCounts = [0, 0, 0, 0, 0, 0, 0];
  const dailyNightCounts = [0, 0, 0, 0, 0, 0, 0];
  const warnings = [];

  let fullWeekCount = 0;
  let weekendOffCount = 0;
  let negativeNbCount = 0;
  let pairConflictCount = 0;
  let leaveExceededCount = 0;
  let examDayOffCount = 0;

  for (const emp of employees) {
    empById.set(emp.id, emp);
    const empDay = dayGrid[emp.id] || {};
    const empNight = nightGrid[emp.id] || {};

    let workCount = 0;
    let datCount = 0;
    let offCount = 0;
    let nbCount = 0;
    let leaveCount = 0;
    let leaveInYearThisWeek = 0;
    let nightWorked = 0;
    const weekendOffDays = [];
    const examOffDays = [];
    const empWarnings = [];

    for (let day = 0; day < 7; day++) {
      const cell = empDay[day];
      const status = cell?.status || 'OFF';

      if (status === 'WORK') {
        workCount++;
        dailyDayActiveCounts[day]++;
      } else if (status === 'DAT') {
        datCount++;
        dailyDayActiveCounts[day]++;
      } else if (status === 'NB') {
        nbCount++;
      } else if (status === 'LEAVE') {
        leaveCount++;
        const cellYear =
          Array.isArray(weekDates) && weekDates[day]
            ? Number(String(weekDates[day]).slice(0, 4))
            : resolvedYear;
        if (cellYear === resolvedYear) {
          leaveInYearThisWeek++;
        }
      } else {
        offCount++;
      }

      const hasExplicitCell = cell !== undefined;
      const isOffOrNb = status === 'OFF' || status === 'NB';
      const isConfiguredFixedOff =
        emp.fixedOffDay !== null &&
        emp.fixedOffDay !== undefined &&
        Number(emp.fixedOffDay) === day;
      if (
        hasExplicitCell &&
        WEEKEND_DAY_INDICES.has(day) &&
        isOffOrNb &&
        !isConfiguredFixedOff &&
        emp.canWorkDay &&
        emp.targetDayShifts >= 6
      ) {
        weekendOffDays.push(day);
        weekendOffCount++;
        warnings.push({
          code: 'WEEKEND_OFF',
          severity: 'warning',
          employeeId: emp.id,
          employeeName: emp.fullName,
          dayIndex: day,
          message: `${emp.fullName} nghỉ ${DAY_NAMES_VI[day]} (hạn chế nghỉ T7/CN)`
        });
      }

      const eventReq = getEmployeeEventRequirementOnDay(emp, day, normalizedExamTypes);
      if (hasExplicitCell && eventReq && isOffOrNb && emp.canWorkDay) {
        examOffDays.push(day);
        examDayOffCount++;
        let msg;
        if (eventReq.reasonType === 'PREP') {
          const nextName =
            eventReq.targetEventType === 'KTM'
              ? 'KTM'
              : eventReq.targetEventType === 'COLLEGE'
                ? 'Sát hạch Cao Đẳng'
                : 'Sát hạch';
          msg = `Trước ngày ${nextName} (${DAY_NAMES_VI[day]}): ${emp.fullName} cần đi làm chuẩn bị`;
        } else if (eventReq.reasonType === 'KTM') {
          msg = `Ngày KTM ${DAY_NAMES_VI[day]}: ${emp.fullName} đang nghỉ (Nhóm 1, Nhóm 2, Nhóm 3 & Diệp/Thúy cần làm full)`;
        } else if (eventReq.reasonType === 'COLLEGE') {
          msg = `Sát hạch Cao Đẳng ${DAY_NAMES_VI[day]}: ${emp.fullName} đang nghỉ (Nhóm 2 sân, CNTT, Cantin & Diệp/Thúy cần làm full)`;
        } else {
          msg = `Ngày Sát hạch ${DAY_NAMES_VI[day]}: ${emp.fullName} đang nghỉ (cần xếp làm full)`;
        }
        warnings.push({
          code: 'EXAM_DAY_OFF',
          severity: 'warning',
          employeeId: emp.id,
          employeeName: emp.fullName,
          dayIndex: day,
          message: msg
        });
      }

      if (emp.canWorkNight && empNight[day]) {
        nightWorked++;
        dailyNightCounts[day]++;
      }
    }

    const dayWorked = workCount + datCount;
    const isFullWeek = dayWorked === 7;
    const openingNb = Number(openingNbByEmployee[emp.id] ?? emp.initialNbBalance ?? 0);
    const earnedNb = isFullWeek ? 1 : 0;
    const usedNb = nbCount;
    const closingNb = openingNb + earnedNb - usedNb;

    // Annual leave quota tracking (default 13 days/year)
    const annualLeaveQuota = Number(emp.annualLeaveQuota ?? DEFAULT_ANNUAL_LEAVE_QUOTA);
    const initialLeaveUsed = Number(emp.initialLeaveUsed ?? 0);
    const annualLeaveUsedOtherWeeks = Number(annualLeaveOtherWeeksByEmployee[emp.id] ?? 0);
    const annualLeaveUsedTotal =
      initialLeaveUsed + annualLeaveUsedOtherWeeks + leaveInYearThisWeek;
    const annualLeaveRemaining = annualLeaveQuota - annualLeaveUsedTotal;
    const isLeaveExceeded = annualLeaveUsedTotal > annualLeaveQuota;

    if (isFullWeek) {
      fullWeekCount++;
      empWarnings.push('FULL_WEEK_OVERTIME');
      warnings.push({
        code: 'FULL_WEEK_OVERTIME',
        severity: 'info',
        employeeId: emp.id,
        employeeName: emp.fullName,
        dayIndex: null,
        message: `${emp.fullName} đi làm full 7/7 ngày (+1 NB cho tuần sau)`
      });
    }

    if (weekendOffDays.length > 0) {
      empWarnings.push('WEEKEND_OFF');
    }

    if (examOffDays.length > 0) {
      empWarnings.push('EXAM_DAY_OFF');
    }

    if (emp.canWorkDay && emp.targetDayShifts === 6 && offCount > 1 && dayWorked > 0) {
      empWarnings.push('EXCESS_OFF');
      warnings.push({
        code: 'EXCESS_OFF',
        severity: 'warning',
        employeeId: emp.id,
        employeeName: emp.fullName,
        dayIndex: null,
        message: `${emp.fullName} nghỉ thường ${offCount} ngày (chuẩn 1 ngày/tuần)`
      });
    }

    if (closingNb < 0) {
      negativeNbCount++;
      empWarnings.push('NEGATIVE_NB');
      warnings.push({
        code: 'NEGATIVE_NB',
        severity: 'error',
        employeeId: emp.id,
        employeeName: emp.fullName,
        dayIndex: null,
        message: `${emp.fullName} vượt quỹ Nghỉ bù NB (số dư ${closingNb})`
      });
    }

    if (isLeaveExceeded) {
      leaveExceededCount++;
      empWarnings.push('LEAVE_QUOTA_EXCEEDED');
      const overDays = annualLeaveUsedTotal - annualLeaveQuota;
      warnings.push({
        code: 'LEAVE_QUOTA_EXCEEDED',
        severity: 'error',
        employeeId: emp.id,
        employeeName: emp.fullName,
        dayIndex: null,
        message: `${emp.fullName} vượt quỹ nghỉ phép năm ${resolvedYear} (${annualLeaveUsedTotal}/${annualLeaveQuota} ngày, vượt ${overDays} ngày)`
      });
    }

    employeeSummaries[emp.id] = {
      employeeId: emp.id,
      dayWorked,
      workCount,
      datCount,
      offCount,
      nbCount,
      leaveCount,
      nightWorked,
      summaryLabel: formatSummaryLabel({ dayWorked, nbCount, leaveCount }),
      isFullWeek,
      openingNb,
      earnedNb,
      usedNb,
      closingNb,
      leaveYear: resolvedYear,
      annualLeaveQuota,
      initialLeaveUsed,
      annualLeaveUsedOtherWeeks,
      annualLeaveUsedThisWeek: leaveInYearThisWeek,
      annualLeaveUsedTotal,
      annualLeaveRemaining,
      isLeaveExceeded,
      weekendOffDays,
      examOffDays,
      pairConflictDays: {},
      warnings: empWarnings
    };
  }

  // Check active NO_SAME_DAY_OFF pair constraints across all 7 days
  for (const constraint of constraints) {
    if (constraint.active === false) continue;
    const empA = empById.get(constraint.employeeAId);
    const empB = empById.get(constraint.employeeBId);
    if (!empA || !empB) continue;

    const gridA = dayGrid[empA.id];
    const gridB = dayGrid[empB.id];
    if (!gridA || !gridB) continue;

    for (let day = 0; day < 7; day++) {
      const cellA = gridA[day];
      const cellB = gridB[day];
      if (!cellA || !cellB) continue;
      if (isOffStatus(cellA.status) && isOffStatus(cellB.status)) {
        pairConflictCount++;

        const sumA = employeeSummaries[empA.id];
        const sumB = employeeSummaries[empB.id];
        if (!sumA.pairConflictDays[day]) sumA.pairConflictDays[day] = [];
        if (!sumB.pairConflictDays[day]) sumB.pairConflictDays[day] = [];
        sumA.pairConflictDays[day].push({
          constraintId: constraint.id,
          partnerId: empB.id,
          partnerName: empB.fullName
        });
        sumB.pairConflictDays[day].push({
          constraintId: constraint.id,
          partnerId: empA.id,
          partnerName: empA.fullName
        });

        if (!sumA.warnings.includes('PAIR_SAME_DAY_OFF')) sumA.warnings.push('PAIR_SAME_DAY_OFF');
        if (!sumB.warnings.includes('PAIR_SAME_DAY_OFF')) sumB.warnings.push('PAIR_SAME_DAY_OFF');

        warnings.push({
          code: 'PAIR_SAME_DAY_OFF',
          severity: 'error',
          employeeId: empA.id,
          partnerId: empB.id,
          employeeName: `${empA.fullName} & ${empB.fullName}`,
          dayIndex: day,
          message: `Vi phạm ràng buộc: ${empA.fullName} và ${empB.fullName} đang nghỉ chung ${DAY_NAMES_VI[day]}`
        });
      }
    }
  }

  let nightMismatchDays = 0;
  for (let day = 0; day < 7; day++) {
    if (dailyNightCounts[day] !== nightShiftTarget) {
      nightMismatchDays++;
      warnings.push({
        code: 'NIGHT_COVERAGE_MISMATCH',
        severity: dailyNightCounts[day] < nightShiftTarget ? 'error' : 'warning',
        employeeId: null,
        employeeName: null,
        dayIndex: day,
        message: `Trực đêm ${DAY_NAMES_VI[day]} có ${dailyNightCounts[day]}/${nightShiftTarget} người`
      });
    }
  }

  return {
    leaveYear: resolvedYear,
    examDays: Object.keys(normalizedExamTypes).map(Number).sort((a, b) => a - b),
    examDayTypes: normalizedExamTypes,
    employeeSummaries,
    dailyDayActiveCounts,
    dailyNightCounts,
    warnings,
    stats: {
      totalEmployees: employees.length,
      fullWeekCount,
      weekendOffCount,
      nightMismatchDays,
      negativeNbCount,
      pairConflictCount,
      leaveExceededCount,
      examDayOffCount
    }
  };
}
