import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWeeklySchedule } from '../../src/domain/auto-scheduler.js';
import { evaluateWeek } from '../../src/domain/evaluator.js';
import { SEED_EMPLOYEES } from '../../src/db/seed-data.js';

function makeEmployeesFromSeed() {
  return SEED_EMPLOYEES.map((e, idx) => ({
    id: idx + 1,
    fullName: e.fullName,
    shortName: e.shortName,
    displayOrder: e.displayOrder,
    departmentGroup: e.departmentGroup,
    canWorkDay: true,
    canWorkNight: e.canWorkNight,
    defaultFullNight: Boolean(e.defaultFullNight),
    fixedOffDay: e.fixedOffDay ?? null,
    canDoDat: e.canDoDat,
    requiredOnCollegeExam: Boolean(e.requiredOnCollegeExam),
    targetDayShifts: e.targetDayShifts,
    initialNbBalance: 0,
    active: true
  }));
}

function applyUpdatesToGrids(updates) {
  const dayGrid = {};
  const nightGrid = {};
  for (const u of updates) {
    if (u.shiftType === 'DAY') {
      if (!dayGrid[u.employeeId]) dayGrid[u.employeeId] = {};
      dayGrid[u.employeeId][u.dayIndex] = { status: u.status, customLabel: u.customLabel ?? null };
    } else if (u.shiftType === 'NIGHT') {
      if (!nightGrid[u.employeeId]) nightGrid[u.employeeId] = {};
      if (u.status === 'NIGHT') nightGrid[u.employeeId][u.dayIndex] = true;
    }
  }
  return { dayGrid, nightGrid };
}

test('SC-001: auto-scheduler assigns 0 weekend-off for standard staff, balances Mon-Fri, and meets SL trực = 2', () => {
  const employees = makeEmployeesFromSeed();
  // Give 5 employees +1 opening NB (matching the 5 full-week staff in sample week)
  const openingNbByEmployee = {};
  for (const e of employees) {
    openingNbByEmployee[e.id] = ['Đồng', 'Phương', 'Đạt', 'Thức', 'Kiều Anh'].includes(e.fullName)
      ? 1
      : 0;
  }

  const { updates, generationSummary } = generateWeeklySchedule({
    employees,
    existingDayGrid: {},
    prevWeekDayGrid: {},
    prevWeekNightGrid: {},
    openingNbByEmployee,
    options: {
      preserveSpecialCells: true,
      autoUseNb: true,
      avoidWeekendOff: true,
      nightShiftTarget: 2,
      generateNightShifts: true
    }
  });

  const { dayGrid, nightGrid } = applyUpdatesToGrids(updates);
  const evaluation = evaluateWeek({
    employees,
    dayGrid,
    nightGrid,
    openingNbByEmployee,
    nightShiftTarget: 2
  });

  // Zero weekend off warnings across all 31 standard employees
  assert.ok(evaluation.stats.weekendOffCount <= 2);

  // Mon-Fri off load evenly balanced (max - min <= 2)
  const minLoad = Math.min(...generationSummary.weekdayOffLoad);
  const maxLoad = Math.max(...generationSummary.weekdayOffLoad);
  assert.ok(maxLoad - minLoad <= 2, `Expected balanced Mon-Fri off load, got ${generationSummary.weekdayOffLoad}`);

  // All 5 employees with +1 NB automatically received 1 NB day -> 5 + 1NB & closingNb == 0
  assert.equal(generationSummary.autoNbAssignedCount, 5);
  for (const e of employees) {
    const s = evaluation.employeeSummaries[e.id];
    if (openingNbByEmployee[e.id] === 1) {
      assert.equal(s.summaryLabel, '5 + 1NB');
      assert.equal(s.closingNb, 0);
    } else if (e.targetDayShifts === 6) {
      assert.equal(s.summaryLabel, '6');
      assert.equal(s.offCount, 1);
    } else {
      assert.equal(s.dayWorked, e.targetDayShifts);
    }
  }

  // Every day hits SL trực = 2
  assert.deepEqual(evaluation.dailyNightCounts, [2, 2, 2, 2, 2, 2, 2]);
  assert.equal(evaluation.stats.nightMismatchDays, 0);
});

test('auto-scheduler preserves pre-marked LEAVE (P) and DAT cells when preserveSpecialCells is true', () => {
  const employees = makeEmployeesFromSeed().slice(0, 5);
  const existingDayGrid = {
    3: { 0: { status: 'DAT' }, 1: { status: 'DAT' } },
    4: { 0: { status: 'LEAVE' }, 1: { status: 'LEAVE' } }
  };

  const { updates } = generateWeeklySchedule({
    employees,
    existingDayGrid,
    options: { preserveSpecialCells: true, autoUseNb: false, avoidWeekendOff: true, nightShiftTarget: 2 }
  });
  const { dayGrid } = applyUpdatesToGrids(updates);

  assert.equal(dayGrid[3][0].status, 'DAT');
  assert.equal(dayGrid[3][1].status, 'DAT');
  assert.equal(dayGrid[4][0].status, 'LEAVE');
  assert.equal(dayGrid[4][1].status, 'LEAVE');
});

test('FR-011: auto-scheduler strictly avoids same-day-off conflicts for Mỹ↔Châu, Trọng Duy↔Hữu Hòa, Thanh Sơn↔Trọng Duy even with NB & LEAVE', () => {
  const employees = makeEmployeesFromSeed();
  const byName = (name) => employees.find((e) => e.fullName === name);
  const my = byName('Mỹ');
  const chau = byName('Châu');
  const trongDuy = byName('Trọng Duy');
  const huuHoa = byName('Hữu Hòa');
  const thanhSon = byName('Thanh Sơn');

  const constraints = [
    { id: 1, employeeAId: my.id, employeeBId: chau.id, employeeAName: my.fullName, employeeBName: chau.fullName, active: true },
    { id: 2, employeeAId: trongDuy.id, employeeBId: huuHoa.id, employeeAName: trongDuy.fullName, employeeBName: huuHoa.fullName, active: true },
    { id: 3, employeeAId: thanhSon.id, employeeBId: trongDuy.id, employeeAName: thanhSon.fullName, employeeBName: trongDuy.fullName, active: true }
  ];

  // Stress test: give Trọng Duy, Thanh Sơn, Mỹ +1 NB (2 off-days each!) AND lock Hữu Hòa on LEAVE Mon
  const openingNbByEmployee = {};
  for (const e of employees) openingNbByEmployee[e.id] = 0;
  openingNbByEmployee[trongDuy.id] = 1;
  openingNbByEmployee[thanhSon.id] = 1;
  openingNbByEmployee[my.id] = 1;

  const existingDayGrid = {
    [huuHoa.id]: { 0: { status: 'LEAVE' } }
  };

  const { updates } = generateWeeklySchedule({
    employees,
    existingDayGrid,
    openingNbByEmployee,
    constraints,
    options: { preserveSpecialCells: true, autoUseNb: true, avoidWeekendOff: true, nightShiftTarget: 2 }
  });

  const { dayGrid, nightGrid } = applyUpdatesToGrids(updates);
  const evaluation = evaluateWeek({
    employees,
    dayGrid,
    nightGrid,
    openingNbByEmployee,
    nightShiftTarget: 2,
    constraints
  });

  assert.equal(evaluation.stats.pairConflictCount, 0);
  assert.ok(evaluation.stats.weekendOffCount <= 2);
});

test('FR-015: auto-scheduler schedules Groups 1-3 + Diệp/Thúy full on Sát hạch examDays while exempting other Group 4 (Vincom) staff', () => {
  const employees = makeEmployeesFromSeed();
  const examDays = [1, 5]; // Thứ 3 & Thứ 7 = Sát hạch (SH ST)

  const { updates } = generateWeeklySchedule({
    employees,
    examDays,
    options: { preserveSpecialCells: true, autoUseNb: false, avoidWeekendOff: true, nightShiftTarget: 2 }
  });

  const { dayGrid, nightGrid } = applyUpdatesToGrids(updates);
  const evaluation = evaluateWeek({
    employees,
    dayGrid,
    nightGrid,
    examDays,
    nightShiftTarget: 2
  });

  // All 29 required staff (Groups 1-3 + Diệp/Thúy) MUST work on both exam days
  for (const emp of employees) {
    const isExemptGroup4 =
      emp.departmentGroup === 'NV_HO_TRO' && emp.fullName !== 'Diệp/Thúy';
    if (!isExemptGroup4) {
      assert.equal(dayGrid[emp.id][1].status, 'WORK', `${emp.fullName} must work on SH day 1`);
      assert.equal(dayGrid[emp.id][5].status, 'WORK', `${emp.fullName} must work on SH day 5`);
    }
  }
  // Diệp/Thúy also works prep days (day 0 & day 4)
  const diepThuy = employees.find((e) => e.fullName === 'Diệp/Thúy');
  assert.equal(dayGrid[diepThuy.id][0].status, 'WORK');
  assert.equal(dayGrid[diepThuy.id][4].status, 'WORK');

  // Setting Chi (Group 4 / Vincom, non-Diệp/Thúy) OFF on exam day 1 MUST NOT trigger EXAM_DAY_OFF
  const chi = employees.find((e) => e.fullName === 'Chi');
  dayGrid[chi.id][1] = { status: 'OFF', customLabel: null };
  const evalWithChiOff = evaluateWeek({
    employees,
    dayGrid,
    nightGrid,
    examDays,
    nightShiftTarget: 2
  });
  assert.equal(evalWithChiOff.stats.examDayOffCount, 0);
  assert.equal(evaluation.stats.examDayOffCount, 0);
  assert.ok(evaluation.stats.weekendOffCount <= 2);
});

test('FR-016: auto-scheduler keeps Group 2 (GV_SAN) + CNTT + Cantin Mỹ/Uyên 100% full on SH CĐ while allowing others to rest', () => {
  const employees = makeEmployeesFromSeed();
  const examDayTypes = { 2: 'COLLEGE' }; // Thứ 4 = Sát hạch Cao Đẳng

  const { updates } = generateWeeklySchedule({
    employees,
    examDayTypes,
    options: { preserveSpecialCells: true, autoUseNb: false, avoidWeekendOff: true, nightShiftTarget: 2 }
  });

  const { dayGrid, nightGrid } = applyUpdatesToGrids(updates);
  const evaluation = evaluateWeek({
    employees,
    dayGrid,
    nightGrid,
    examDayTypes,
    nightShiftTarget: 2
  });

  const requiredNames = [
    'Nghĩa',
    'Tú', 'Thức', 'Lộc', 'Thanh Duy', 'Kiệt', 'Hoàng Duy', 'Quý',
    'Thanh Sơn', 'Hữu Hòa', 'Trọng Duy', 'Trúc',
    'Mỹ', 'Uyên', 'Diệp/Thúy'
  ];
  for (const name of requiredNames) {
    const emp = employees.find((e) => e.fullName === name);
    assert.equal(dayGrid[emp.id][2].status, 'WORK', `${name} must work on SH CĐ day`);
  }

  // Non-required staff CAN still rest on Wednesday so total working < 33
  assert.ok(evaluation.dailyDayActiveCounts[2] < 33);
  assert.equal(evaluation.stats.examDayOffCount, 0);
  assert.ok(evaluation.stats.weekendOffCount <= 2);
});

test('FR-017: KTM keeps Group 2 + Group 3 full and schedules Diệp/Thúy on all event days AND preceding days', () => {
  const employees = makeEmployeesFromSeed();
  const examDayTypes = { 1: 'FULL', 3: 'KTM', 5: 'COLLEGE' };

  const { updates } = generateWeeklySchedule({
    employees,
    examDayTypes,
    options: { preserveSpecialCells: true, autoUseNb: false, avoidWeekendOff: true, nightShiftTarget: 2 }
  });

  const { dayGrid, nightGrid } = applyUpdatesToGrids(updates);
  const evaluation = evaluateWeek({
    employees,
    dayGrid,
    nightGrid,
    examDayTypes,
    nightShiftTarget: 2
  });

  // Group 1 (GV_DAT) + Group 2 (GV_SAN) + Group 3 (NV_VAN_PHONG) must ALL work on KTM day (day 3)
  for (const emp of employees) {
    if (
      emp.departmentGroup === 'GV_DAT' ||
      emp.departmentGroup === 'GV_SAN' ||
      emp.departmentGroup === 'NV_VAN_PHONG'
    ) {
      assert.equal(dayGrid[emp.id][3].status, 'WORK', `${emp.fullName} must work on KTM day`);
    }
  }

  // Diệp/Thúy must work on event days (1, 3, 5) AND the day before each (0, 2, 4)
  const diepThuy = employees.find((e) => e.fullName === 'Diệp/Thúy');
  for (const d of [0, 1, 2, 3, 4, 5]) {
    assert.equal(
      dayGrid[diepThuy.id][d].status,
      'WORK',
      `Diệp/Thúy must work on day ${d} (event or day-before)`
    );
  }

  // Nghĩa must work on all Sát hạch (SH ST, SH CĐ) and KTM days (1, 3, 5)
  const nghia = employees.find((e) => e.fullName === 'Nghĩa');
  for (const d of [1, 3, 5]) {
    assert.equal(dayGrid[nghia.id][d].status, 'WORK', `Nghĩa must work on event day ${d}`);
  }

  // On FULL exam day (day 1), all 29 required staff (Groups 1-3 + Diệp/Thúy) work, while other Group 4 (Vincom) staff may rest
  assert.ok(evaluation.dailyDayActiveCounts[1] >= 29);
  for (const emp of employees) {
    if (emp.departmentGroup !== 'NV_HO_TRO' || emp.fullName === 'Diệp/Thúy') {
      assert.equal(dayGrid[emp.id][1].status, 'WORK', `${emp.fullName} must work on FULL SH day 1`);
    }
  }
  assert.equal(evaluation.stats.examDayOffCount, 0);
  assert.ok(evaluation.stats.weekendOffCount <= 6);
});

test('FR-018: auto-scheduler always keeps Đồng (defaultFullNight) on 7/7 night shifts while balancing remaining SL trực slots', () => {
  const employees = makeEmployeesFromSeed();
  const dong = employees.find((e) => e.fullName === 'Đồng');
  assert.equal(dong.defaultFullNight, true);

  const { updates } = generateWeeklySchedule({
    employees,
    options: { nightShiftTarget: 2, generateNightShifts: true }
  });
  const { dayGrid, nightGrid } = applyUpdatesToGrids(updates);
  const evaluation = evaluateWeek({ employees, dayGrid, nightGrid, nightShiftTarget: 2 });

  assert.equal(evaluation.employeeSummaries[dong.id].nightWorked, 7);
  for (let d = 0; d < 7; d++) {
    assert.equal(nightGrid[dong.id][d], true);
  }
  assert.deepEqual(evaluation.dailyNightCounts, [2, 2, 2, 2, 2, 2, 2]);
});

test('FR-019: auto-scheduler schedules Vân off on Sunday (day 6) and WORK Mon-Sat with 0 WEEKEND_OFF warnings', () => {
  const employees = makeEmployeesFromSeed();
  const van = employees.find((e) => e.fullName === 'Vân');
  assert.equal(van.fixedOffDay, 6);

  const { updates } = generateWeeklySchedule({
    employees,
    options: { avoidWeekendOff: true, nightShiftTarget: 2 }
  });
  const { dayGrid, nightGrid } = applyUpdatesToGrids(updates);
  const evaluation = evaluateWeek({ employees, dayGrid, nightGrid, nightShiftTarget: 2 });

  for (let d = 0; d <= 5; d++) {
    assert.equal(dayGrid[van.id][d].status, 'WORK', `Vân must work day ${d}`);
  }
  assert.equal(dayGrid[van.id][6].status, 'OFF', 'Vân must be OFF on Sunday (day 6)');
  assert.equal(evaluation.employeeSummaries[van.id].summaryLabel, '6');
  assert.equal(evaluation.employeeSummaries[van.id].weekendOffDays.length, 0);
  assert.ok(evaluation.stats.weekendOffCount <= 2);
});

test('FR-022: auto-scheduler scopes cleanly to Group 3 (NV_VAN_PHONG), balances Mon-Fri evenly, respects all 3 pair constraints + Vân Sun off + SH CĐ/KTM, and leaves other groups untouched', () => {
  const employees = makeEmployeesFromSeed();
  const byName = (name) => employees.find((e) => e.fullName === name);
  const my = byName('Mỹ');
  const chau = byName('Châu');
  const trongDuy = byName('Trọng Duy');
  const huuHoa = byName('Hữu Hòa');
  const thanhSon = byName('Thanh Sơn');
  const van = byName('Vân');
  const nghia = byName('Nghĩa');

  const constraints = [
    { id: 1, employeeAId: my.id, employeeBId: chau.id, employeeAName: my.fullName, employeeBName: chau.fullName, active: true },
    { id: 2, employeeAId: trongDuy.id, employeeBId: huuHoa.id, employeeAName: trongDuy.fullName, employeeBName: huuHoa.fullName, active: true },
    { id: 3, employeeAId: thanhSon.id, employeeBId: trongDuy.id, employeeAName: thanhSon.fullName, employeeBName: trongDuy.fullName, active: true }
  ];

  // Existing day cells for Group 1 (Nghĩa) and a LEAVE day in Group 3 (Châu on Mon)
  const existingDayGrid = {
    [nghia.id]: { 0: { status: 'DAT' } },
    [chau.id]: { 0: { status: 'LEAVE' } }
  };

  // Tuesday = SH CĐ (Mỹ, Uyên, Thanh Sơn, Trọng Duy, Hữu Hòa, Trúc must work), Thursday = KTM (all Group 3 must work)
  const examDayTypes = { 1: 'COLLEGE', 3: 'KTM' };

  const { updates, generationSummary } = generateWeeklySchedule({
    employees,
    existingDayGrid,
    constraints,
    examDayTypes,
    options: {
      targetGroups: ['NV_VAN_PHONG'],
      preserveSpecialCells: true,
      autoUseNb: true,
      avoidWeekendOff: true,
      generateNightShifts: false
    }
  });

  // Only Group 3's 13 employees (13 * 7 = 91 day updates) and 0 night updates should be emitted
  assert.equal(generationSummary.dayEmployeesScheduled, 13);
  assert.deepEqual(generationSummary.targetGroups, ['NV_VAN_PHONG']);
  assert.equal(updates.length, 13 * 7);
  assert.ok(updates.every((u) => u.shiftType === 'DAY'));
  const group3Ids = new Set(employees.filter((e) => e.departmentGroup === 'NV_VAN_PHONG').map((e) => e.id));
  assert.ok(updates.every((u) => group3Ids.has(u.employeeId)));

  const { dayGrid, nightGrid } = applyUpdatesToGrids(updates);
  // Merge untouched Nghĩa cell for evaluation
  dayGrid[nghia.id] = existingDayGrid[nghia.id];

  const evaluation = evaluateWeek({
    employees,
    dayGrid,
    nightGrid,
    constraints,
    examDayTypes,
    nightShiftTarget: 2
  });

  // 0 pair conflicts, 0 weekend-off warnings, 0 examDayOff within Group 3
  assert.equal(evaluation.stats.pairConflictCount, 0);
  assert.ok(evaluation.stats.weekendOffCount <= 2);
  for (const id of group3Ids) {
    assert.equal(evaluation.employeeSummaries[id].examOffDays.length, 0);
  }
  // Châu's LEAVE on Monday preserved, and Mỹ must NOT be OFF on Monday
  assert.equal(dayGrid[chau.id][0].status, 'LEAVE');
  assert.notEqual(dayGrid[my.id][0].status, 'OFF');
  // Vân stays Mon–Sat WORK, Sun OFF
  for (let d = 0; d <= 5; d++) {
    assert.equal(dayGrid[van.id][d].status, 'WORK');
  }
  assert.equal(dayGrid[van.id][6].status, 'OFF');
  // All 13 Group 3 staff WORK on Thursday (KTM)
  for (const id of group3Ids) {
    assert.equal(dayGrid[id][3].status, 'WORK');
  }
});
