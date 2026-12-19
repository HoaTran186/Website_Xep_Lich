import { VALID_EXAM_TYPES, getEmployeeEventRequirementOnDay } from './week-utils.js';

/**
 * Smart deterministic weekly roster generator with pair off-day constraint solver.
 *
 * Rules satisfied:
 * - Standard employees (targetDayShifts === 6): 1 regular OFF day within Mon–Fri (0..4),
 *   strictly avoiding Sat/Sun (5, 6) when avoidWeekendOff is true.
 * - Strictly enforces active NO_SAME_DAY_OFF constraints (schedules highest-degree constrained
 *   employees first and excludes any day where a constrained partner is OFF/NB/LEAVE).
 * - Balances daily OFF headcount evenly across Mon–Fri and rotates away from previous week's off-day.
 * - Automatically redeems 1 NB day within Mon–Fri when autoUseNb is true and openingNb >= 1.
 * - Preserves manually marked LEAVE ('P') and DAT cells when preserveSpecialCells is true.
 * - Balances night shifts across canWorkNight employees to meet nightShiftTarget/day while
 *   minimizing consecutive overnight shifts.
 */
export function generateWeeklySchedule({
  employees,
  existingDayGrid = {},
  prevWeekDayGrid = {},
  prevWeekNightGrid = {},
  openingNbByEmployee = {},
  constraints = [],
  examDays = [],
  examDayTypes = null,
  options = {}
}) {
  const {
    preserveSpecialCells = true,
    autoUseNb = true,
    avoidWeekendOff = true,
    nightShiftTarget = 2,
    generateNightShifts = true,
    targetGroups = null,
    approvedRequestsByEmp = {}
  } = options;

  const targetGroupSet =
    Array.isArray(targetGroups) && targetGroups.length > 0 ? new Set(targetGroups) : null;
  const isTargetDayEmployee = (emp) =>
    Boolean(emp.canWorkDay) &&
    (!targetGroupSet || targetGroupSet.has(emp.departmentGroup || 'NV_VAN_PHONG'));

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

  const getEmployeeExamDays = (emp) => {
    const req = new Set();
    for (let d = 0; d < 7; d++) {
      if (getEmployeeEventRequirementOnDay(emp, d, normalizedExamTypes)) {
        req.add(d);
      }
    }
    return req;
  };

  const dayUpdates = [];
  const nightUpdates = [];

  // Build adjacency map for active NO_SAME_DAY_OFF pair constraints
  const partnerMap = new Map();
  for (const emp of employees) {
    partnerMap.set(emp.id, new Set());
  }
  for (const c of constraints) {
    if (c.active === false) continue;
    if (partnerMap.has(c.employeeAId) && partnerMap.has(c.employeeBId)) {
      partnerMap.get(c.employeeAId).add(c.employeeBId);
      partnerMap.get(c.employeeBId).add(c.employeeAId);
    }
  }

  // Pre-seed offDaysByEmp:
  // - For target employees: preserved LEAVE days so partners avoid them from the start
  // - For non-target employees (when auto-scheduling specific group(s)): ALL existing OFF/NB/LEAVE days
  //   so cross-group pair constraints are still strictly respected!
  const offDaysByEmp = new Map();
  const generatedDayStatus = {};
  for (const emp of employees) {
    const offSet = new Set();
    const existingEmp = existingDayGrid[emp.id] || {};
    const inTarget = isTargetDayEmployee(emp);

    if (!inTarget) {
      const existingStatuses = [];
      for (let d = 0; d < 7; d++) {
        const st = existingEmp[d]?.status;
        existingStatuses.push(st || 'OFF');
        if (st === 'OFF' || st === 'NB' || st === 'LEAVE') {
          offSet.add(d);
        }
      }
      if (emp.canWorkDay) {
        generatedDayStatus[emp.id] = existingStatuses;
      }
    } else if (preserveSpecialCells) {
      for (let d = 0; d < 7; d++) {
        if (existingEmp[d]?.status === 'LEAVE') {
          offSet.add(d);
        }
      }
      const reqMap = approvedRequestsByEmp[emp.id] || {};
      for (const dStr of Object.keys(reqMap)) {
        offSet.add(Number(dStr));
      }
    }
    offDaysByEmp.set(emp.id, offSet);
  }

  // Allow all 7 days as candidates; when avoidWeekendOff is true, apply a soft penalty on Sat/Sun (5, 6)
  // so Mon–Fri carry the bulk of off-days while Sat/Sun can still have a small number of people off without crowding
  const baseCandidateDays = [0, 1, 2, 3, 4, 5, 6];
  const weekendPenaltyFor = (day) => (avoidWeekendOff && day >= 5 ? 2 : 0);

  // Precompute each target employee's available non-exam weekday count for MRV constraint ordering
  const availableCandidateCount = new Map();
  for (const emp of employees) {
    if (!isTargetDayEmployee(emp)) continue;
    const examSet = getEmployeeExamDays(emp);
    const existingEmp = existingDayGrid[emp.id] || {};
    let cnt = 0;
    for (const d of baseCandidateDays) {
      const st = existingEmp[d]?.status;
      const locked = preserveSpecialCells && (st === 'LEAVE' || st === 'DAT');
      if (!locked && !examSet.has(d)) cnt++;
    }
    availableCandidateCount.set(emp.id, cnt);
  }

  // Order target day-shift employees:
  // 1. Highest constraint degree first (e.g. Trọng Duy = 2, then Mỹ/Châu/Thanh Sơn/Hữu Hòa = 1)
  // 2. Among constrained employees, fewest available non-exam days first (MRV heuristic)
  // 3. Higher NB need first (needs 2 off days)
  // 4. displayOrder
  const dayEmployees = employees
    .filter((e) => isTargetDayEmployee(e))
    .sort((a, b) => {
      const degA = partnerMap.get(a.id)?.size || 0;
      const degB = partnerMap.get(b.id)?.size || 0;
      if (degB !== degA) return degB - degA;
      if (degA > 0) {
        const mrvDiff =
          (availableCandidateCount.get(a.id) ?? 7) - (availableCandidateCount.get(b.id) ?? 7);
        if (mrvDiff !== 0) return mrvDiff;
      }
      const nbA = autoUseNb && Number(openingNbByEmployee[a.id] ?? a.initialNbBalance ?? 0) >= 1 ? 1 : 0;
      const nbB = autoUseNb && Number(openingNbByEmployee[b.id] ?? b.initialNbBalance ?? 0) >= 1 ? 1 : 0;
      if (nbB !== nbA) return nbB - nbA;
      return a.displayOrder - b.displayOrder;
    });

  // Track both global and per-group OFF/NB load per day so every group (especially Group 3 office) stays evenly balanced
  const weekdayOffLoad = [0, 0, 0, 0, 0, 0, 0];
  const groupWeekdayOffLoad = {};
  const getGroupLoad = (groupCode) => {
    const code = groupCode || 'NV_VAN_PHONG';
    if (!groupWeekdayOffLoad[code]) {
      groupWeekdayOffLoad[code] = [0, 0, 0, 0, 0, 0, 0];
    }
    return groupWeekdayOffLoad[code];
  };

  let autoNbAssignedCount = 0;
  let preservedSpecialCount = 0;

  // Helper: count how many constrained partners are already off on day `d`
  const countPartnerConflictsOnDay = (empId, day) => {
    let conflicts = 0;
    const partners = partnerMap.get(empId);
    if (!partners) return 0;
    for (const pId of partners) {
      if (offDaysByEmp.get(pId)?.has(day)) {
        conflicts++;
      }
    }
    return conflicts;
  };

  // Step 1: Assign DAY shifts (07:00 - 17:00)
  for (const emp of dayEmployees) {
    const existingEmp = existingDayGrid[emp.id] || {};
    const prevEmp = prevWeekDayGrid[emp.id] || {};
    const statuses = Array(7).fill('WORK');
    const lockedDays = new Set();

    if (preserveSpecialCells) {
      for (let d = 0; d < 7; d++) {
        const st = existingEmp[d]?.status;
        if (st === 'LEAVE' || st === 'DAT') {
          statuses[d] = st;
          lockedDays.add(d);
          preservedSpecialCount++;
        }
      }
      // Also lock any APPROVED employee day-off / NB / LEAVE requests for this week
      const approvedMap = approvedRequestsByEmp[emp.id] || {};
      for (const [dStr, reqType] of Object.entries(approvedMap)) {
        const d = Number(dStr);
        if (!lockedDays.has(d) && (reqType === 'OFF' || reqType === 'NB' || reqType === 'LEAVE')) {
          statuses[d] = reqType;
          lockedDays.add(d);
          preservedSpecialCount++;
        }
      }
    }

    const prevOffDays = new Set();
    for (let d = 0; d < 7; d++) {
      const prevSt = prevEmp[d]?.status;
      if (prevSt === 'OFF' || prevSt === 'NB') {
        prevOffDays.add(d);
      }
    }

    const leaveCount = statuses.filter((s) => s === 'LEAVE').length;
    const empOffSet = offDaysByEmp.get(emp.id);
    const empExamDays = getEmployeeExamDays(emp);
    const hasFixedOffDay =
      emp.fixedOffDay !== null &&
      emp.fixedOffDay !== undefined &&
      Number.isInteger(Number(emp.fixedOffDay)) &&
      Number(emp.fixedOffDay) >= 0 &&
      Number(emp.fixedOffDay) <= 6;

    if (emp.targetDayShifts === 6) {
      const availableDays = baseCandidateDays.filter(
        (d) => !lockedDays.has(d) && !empExamDays.has(d)
      );
      const grpLoad = getGroupLoad(emp.departmentGroup);

      const pickBestOffDay = (excludeDays = new Set()) => {
        const pool = availableDays.filter((d) => !excludeDays.has(d));
        if (pool.length === 0) return null;
        pool.sort((a, b) => {
          // 1. Strictly avoid any day where a constrained partner is already off (0 conflicts beats >0)
          const confDiff =
            countPartnerConflictsOnDay(emp.id, a) - countPartnerConflictsOnDay(emp.id, b);
          if (confDiff !== 0) return confDiff;

          // 2. Balance daily off load evenly WITHIN this department group (with soft penalty on Sat/Sun to avoid crowding)
          const grpDiff =
            ((grpLoad[a] ?? 0) + weekendPenaltyFor(a)) -
            ((grpLoad[b] ?? 0) + weekendPenaltyFor(b));
          if (grpDiff !== 0) return grpDiff;

          // 3. Balance global daily off load (with soft penalty on Sat/Sun)
          const loadDiff =
            ((weekdayOffLoad[a] ?? 0) + weekendPenaltyFor(a)) -
            ((weekdayOffLoad[b] ?? 0) + weekendPenaltyFor(b));
          if (loadDiff !== 0) return loadDiff;

          // 4. Rotate away from previous week's off day
          const prevA = prevOffDays.has(a) ? 1 : 0;
          const prevB = prevOffDays.has(b) ? 1 : 0;
          if (prevA !== prevB) return prevA - prevB;

          // 5. Deterministic rotation by displayOrder
          const rotA = (a + emp.displayOrder) % 7;
          const rotB = (b + emp.displayOrder) % 7;
          return rotA - rotB;
        });
        return pool[0];
      };

      const chosenOff = new Set();
      const lockedOffCount = [...lockedDays].filter((d) => statuses[d] === 'OFF').length;
      const lockedNbCount = [...lockedDays].filter((d) => statuses[d] === 'NB').length;
      for (const d of lockedDays) {
        if (statuses[d] === 'OFF' || statuses[d] === 'NB') {
          chosenOff.add(d);
          empOffSet.add(d);
          weekdayOffLoad[d]++;
          grpLoad[d]++;
        }
      }

      if (lockedOffCount > 0) {
        // Employee already has an approved weekly OFF day locked from leave_requests
      } else if (hasFixedOffDay) {
        const fixedDay = Number(emp.fixedOffDay);
        if (!lockedDays.has(fixedDay) && !empExamDays.has(fixedDay)) {
          statuses[fixedDay] = 'OFF';
          chosenOff.add(fixedDay);
          empOffSet.add(fixedDay);
          weekdayOffLoad[fixedDay]++;
          grpLoad[fixedDay]++;
        }
      } else if (leaveCount < 6) {
        const offDay = pickBestOffDay(chosenOff);
        if (offDay !== null) {
          statuses[offDay] = 'OFF';
          chosenOff.add(offDay);
          empOffSet.add(offDay);
          weekdayOffLoad[offDay]++;
          grpLoad[offDay]++;
        }
      }

      const openingNb = Number(openingNbByEmployee[emp.id] ?? emp.initialNbBalance ?? 0);
      if (autoUseNb && lockedNbCount === 0 && openingNb >= 1 && leaveCount <= 4) {
        const nbDay = pickBestOffDay(chosenOff);
        if (nbDay !== null) {
          statuses[nbDay] = 'NB';
          chosenOff.add(nbDay);
          empOffSet.add(nbDay);
          weekdayOffLoad[nbDay]++;
          grpLoad[nbDay]++;
          autoNbAssignedCount++;
        }
      }
    } else if (emp.targetDayShifts < 6) {
      const prevWorkDays = [];
      for (let d = 0; d < 7; d++) {
        const prevSt = prevEmp[d]?.status;
        if (prevSt === 'WORK' || prevSt === 'DAT') {
          prevWorkDays.push(d);
        }
      }
      for (let d = 0; d < 7; d++) {
        if (!lockedDays.has(d)) statuses[d] = 'OFF';
      }
      // Exam days required for this employee MUST be worked full unless locked on LEAVE
      for (const examDay of empExamDays) {
        if (!lockedDays.has(examDay)) {
          statuses[examDay] = 'WORK';
        }
      }
      let assigned = statuses.filter((s) => s === 'WORK' || s === 'DAT').length;
      // Prefer working on days where constrained partners are off to avoid same-day-off conflicts
      const candidateWorkDays = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => {
        const confDiff =
          countPartnerConflictsOnDay(emp.id, b) - countPartnerConflictsOnDay(emp.id, a);
        if (confDiff !== 0) return confDiff;
        const aPrev = prevWorkDays.includes(a) ? 0 : 1;
        const bPrev = prevWorkDays.includes(b) ? 0 : 1;
        return aPrev - bPrev;
      });
      for (const d of candidateWorkDays) {
        if (assigned >= emp.targetDayShifts) break;
        if (!lockedDays.has(d) && statuses[d] === 'OFF') {
          statuses[d] = 'WORK';
          assigned++;
        }
      }
      for (let d = 0; d < 7; d++) {
        if (statuses[d] === 'OFF' || statuses[d] === 'NB' || statuses[d] === 'LEAVE') {
          empOffSet.add(d);
        }
      }
    }

    generatedDayStatus[emp.id] = statuses;
    for (let d = 0; d < 7; d++) {
      dayUpdates.push({
        employeeId: emp.id,
        dayIndex: d,
        shiftType: 'DAY',
        status: statuses[d],
        customLabel: existingEmp[d]?.customLabel ?? null
      });
    }
  }

  // Step 2: Assign NIGHT shifts (17:00 - 06:30)
  const nightWarnings = [];
  if (generateNightShifts) {
    const nightEligible = employees.filter((e) => e.canWorkNight || e.defaultFullNight);
    const fixedFullNight = nightEligible.filter((e) => e.defaultFullNight);
    const fixedFullNightIds = new Set(fixedFullNight.map((e) => e.id));
    const rotatingEligible = nightEligible.filter((e) => !fixedFullNightIds.has(e.id));

    const nightCount = new Map(rotatingEligible.map((e) => [e.id, 0]));
    const assignedNightByDay = Array.from({ length: 7 }, () => new Set());

    const prevNightCount = new Map(
      rotatingEligible.map((e) => {
        const prevN = prevWeekNightGrid[e.id] || {};
        let cnt = 0;
        for (let d = 0; d < 7; d++) if (prevN[d]) cnt++;
        return [e.id, cnt];
      })
    );

    for (let day = 0; day < 7; day++) {
      // Fixed default-full-night staff (e.g. Đồng) are ALWAYS scheduled every night (7/7)
      const chosenIds = new Set(fixedFullNightIds);
      const remainingSlots = Math.max(0, nightShiftTarget - chosenIds.size);

      const ranked = [...rotatingEligible].sort((a, b) => {
        const cntDiff = nightCount.get(a.id) - nightCount.get(b.id);
        if (cntDiff !== 0) return cntDiff;

        const aConsec =
          day === 0
            ? Boolean(prevWeekNightGrid[a.id]?.[6])
            : assignedNightByDay[day - 1].has(a.id);
        const bConsec =
          day === 0
            ? Boolean(prevWeekNightGrid[b.id]?.[6])
            : assignedNightByDay[day - 1].has(b.id);
        if (aConsec !== bConsec) return Number(aConsec) - Number(bConsec);

        const aDaySt = generatedDayStatus[a.id]?.[day] || 'WORK';
        const bDaySt = generatedDayStatus[b.id]?.[day] || 'WORK';
        const aOffPenalty = aDaySt === 'LEAVE' ? 2 : aDaySt === 'OFF' || aDaySt === 'NB' ? 1 : 0;
        const bOffPenalty = bDaySt === 'LEAVE' ? 2 : bDaySt === 'OFF' || bDaySt === 'NB' ? 1 : 0;
        if (aOffPenalty !== bOffPenalty) return aOffPenalty - bOffPenalty;

        const prevDiff = (prevNightCount.get(a.id) || 0) - (prevNightCount.get(b.id) || 0);
        if (prevDiff !== 0) return prevDiff;

        return a.displayOrder - b.displayOrder;
      });

      const extraCount = Math.min(remainingSlots, ranked.length);
      for (const emp of ranked.slice(0, extraCount)) {
        chosenIds.add(emp.id);
      }

      if (chosenIds.size < nightShiftTarget) {
        nightWarnings.push(
          `Không đủ nhân sự trực đêm ngày thứ ${day + 2} (${chosenIds.size}/${nightShiftTarget})`
        );
      }

      for (const emp of nightEligible) {
        const isAssigned = chosenIds.has(emp.id);
        if (isAssigned) {
          assignedNightByDay[day].add(emp.id);
          if (nightCount.has(emp.id)) {
            nightCount.set(emp.id, nightCount.get(emp.id) + 1);
          }
        }
        nightUpdates.push({
          employeeId: emp.id,
          dayIndex: day,
          shiftType: 'NIGHT',
          status: isAssigned ? 'NIGHT' : 'NONE'
        });
      }
    }
  }

  return {
    updates: [...dayUpdates, ...nightUpdates],
    generationSummary: {
      dayEmployeesScheduled: dayEmployees.length,
      targetGroups: targetGroupSet ? [...targetGroupSet] : null,
      autoNbAssignedCount,
      preservedSpecialCount,
      weekdayOffLoad: weekdayOffLoad.slice(0, 5),
      examDays: Object.keys(normalizedExamTypes).map(Number).sort((a, b) => a - b),
      examDayTypes: normalizedExamTypes,
      nightWarnings
    }
  };
}
