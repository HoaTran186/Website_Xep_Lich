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
    generateNightShifts = true
  } = options;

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

  // Pre-seed offDaysByEmp with preserved LEAVE days so partners avoid them from the start
  const offDaysByEmp = new Map();
  for (const emp of employees) {
    const offSet = new Set();
    if (preserveSpecialCells) {
      const existingEmp = existingDayGrid[emp.id] || {};
      for (let d = 0; d < 7; d++) {
        if (existingEmp[d]?.status === 'LEAVE') {
          offSet.add(d);
        }
      }
    }
    offDaysByEmp.set(emp.id, offSet);
  }

  // Order day-shift employees: highest constraint degree first, then higher NB need, then displayOrder
  const dayEmployees = employees
    .filter((e) => e.canWorkDay)
    .sort((a, b) => {
      const degDiff = (partnerMap.get(b.id)?.size || 0) - (partnerMap.get(a.id)?.size || 0);
      if (degDiff !== 0) return degDiff;
      const nbA = autoUseNb && Number(openingNbByEmployee[a.id] ?? a.initialNbBalance ?? 0) >= 1 ? 1 : 0;
      const nbB = autoUseNb && Number(openingNbByEmployee[b.id] ?? b.initialNbBalance ?? 0) >= 1 ? 1 : 0;
      if (nbB !== nbA) return nbB - nbA;
      return a.displayOrder - b.displayOrder;
    });

  // Track how many employees are OFF or NB per day so non-exam weekdays stay evenly balanced
  const weekdayOffLoad = [0, 0, 0, 0, 0, 0, 0];
  const baseCandidateDays = avoidWeekendOff ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6];
  const generatedDayStatus = {};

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

      const pickBestOffDay = (excludeDays = new Set()) => {
        const pool = availableDays.filter((d) => !excludeDays.has(d));
        if (pool.length === 0) return null;
        pool.sort((a, b) => {
          // 1. Strictly avoid any day where a constrained partner is already off (0 conflicts beats >0)
          const confDiff =
            countPartnerConflictsOnDay(emp.id, a) - countPartnerConflictsOnDay(emp.id, b);
          if (confDiff !== 0) return confDiff;

          // 2. Balance daily off load across Mon–Fri
          const loadDiff = (weekdayOffLoad[a] ?? 0) - (weekdayOffLoad[b] ?? 0);
          if (loadDiff !== 0) return loadDiff;

          // 3. Rotate away from previous week's off day
          const prevA = prevOffDays.has(a) ? 1 : 0;
          const prevB = prevOffDays.has(b) ? 1 : 0;
          if (prevA !== prevB) return prevA - prevB;

          // 4. Deterministic rotation by displayOrder
          const rotA = (a + emp.displayOrder) % 7;
          const rotB = (b + emp.displayOrder) % 7;
          return rotA - rotB;
        });
        return pool[0];
      };

      const chosenOff = new Set();
      if (hasFixedOffDay) {
        const fixedDay = Number(emp.fixedOffDay);
        if (!lockedDays.has(fixedDay) && !empExamDays.has(fixedDay)) {
          statuses[fixedDay] = 'OFF';
          chosenOff.add(fixedDay);
          empOffSet.add(fixedDay);
          weekdayOffLoad[fixedDay]++;
        }
      } else if (leaveCount < 6) {
        const offDay = pickBestOffDay(chosenOff);
        if (offDay !== null) {
          statuses[offDay] = 'OFF';
          chosenOff.add(offDay);
          empOffSet.add(offDay);
          weekdayOffLoad[offDay]++;
        }
      }

      const openingNb = Number(openingNbByEmployee[emp.id] ?? emp.initialNbBalance ?? 0);
      if (autoUseNb && openingNb >= 1 && leaveCount <= 4) {
        const nbDay = pickBestOffDay(chosenOff);
        if (nbDay !== null) {
          statuses[nbDay] = 'NB';
          chosenOff.add(nbDay);
          empOffSet.add(nbDay);
          weekdayOffLoad[nbDay]++;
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
      dayEmployeesScheduled: Object.keys(generatedDayStatus).length,
      autoNbAssignedCount,
      preservedSpecialCount,
      weekdayOffLoad: weekdayOffLoad.slice(0, 5),
      examDays: Object.keys(normalizedExamTypes).map(Number).sort((a, b) => a - b),
      examDayTypes: normalizedExamTypes,
      nightWarnings
    }
  };
}
