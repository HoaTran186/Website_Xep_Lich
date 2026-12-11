import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWeek, formatSummaryLabel } from '../../src/domain/evaluator.js';

test('formatSummaryLabel matches LỊCH TRỰC TUẦN conventions', () => {
  assert.equal(formatSummaryLabel({ dayWorked: 7, nbCount: 0, leaveCount: 0 }), '7');
  assert.equal(formatSummaryLabel({ dayWorked: 6, nbCount: 0, leaveCount: 0 }), '6');
  assert.equal(formatSummaryLabel({ dayWorked: 5, nbCount: 1, leaveCount: 0 }), '5 + 1NB');
  assert.equal(formatSummaryLabel({ dayWorked: 3, nbCount: 0, leaveCount: 3 }), '3 + 3 P');
  assert.equal(formatSummaryLabel({ dayWorked: 4, nbCount: 1, leaveCount: 1 }), '4 + 1NB + 1 P');
});

test('evaluateWeek detects full-week +1 NB accrual, weekend-off warning, excess-off, and night coverage', () => {
  const employees = [
    { id: 1, fullName: 'Đồng', shortName: 'Đồng', canWorkDay: true, canWorkNight: true, targetDayShifts: 6, initialNbBalance: 0 },
    { id: 2, fullName: 'Vân', shortName: 'Vân', canWorkDay: true, canWorkNight: false, targetDayShifts: 6, initialNbBalance: 0 },
    { id: 3, fullName: 'Lộc', shortName: 'Lộc', canWorkDay: true, canWorkNight: true, targetDayShifts: 6, initialNbBalance: 0 }
  ];

  const dayGrid = {
    // Full 7/7 week (5 WORK + 2 DAT) -> earns +1 NB
    1: {
      0: { status: 'WORK' }, 1: { status: 'DAT' }, 2: { status: 'WORK' },
      3: { status: 'DAT' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'WORK' }
    },
    // Off on Sunday (day 6) -> WEEKEND_OFF warning
    2: {
      0: { status: 'WORK' }, 1: { status: 'WORK' }, 2: { status: 'WORK' },
      3: { status: 'WORK' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'OFF' }
    },
    // 2 regular OFF days -> EXCESS_OFF warning
    3: {
      0: { status: 'WORK' }, 1: { status: 'WORK' }, 2: { status: 'OFF' },
      3: { status: 'OFF' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'WORK' }
    }
  };

  // Day 0 has 2 night staff, day 1 has 1 night staff (mismatch against target 2)
  const nightGrid = {
    1: { 0: true, 1: true },
    3: { 0: true }
  };

  const res = evaluateWeek({
    employees,
    dayGrid,
    nightGrid,
    openingNbByEmployee: { 1: 0, 2: 0, 3: 0 },
    nightShiftTarget: 2
  });

  // Đồng: 7 shifts, +1 NB
  assert.equal(res.employeeSummaries[1].dayWorked, 7);
  assert.equal(res.employeeSummaries[1].isFullWeek, true);
  assert.equal(res.employeeSummaries[1].earnedNb, 1);
  assert.equal(res.employeeSummaries[1].closingNb, 1);
  assert.equal(res.employeeSummaries[1].summaryLabel, '7');
  assert.ok(res.employeeSummaries[1].warnings.includes('FULL_WEEK_OVERTIME'));

  // Vân: weekend off warning on day 6
  assert.deepEqual(res.employeeSummaries[2].weekendOffDays, [6]);
  assert.ok(res.employeeSummaries[2].warnings.includes('WEEKEND_OFF'));

  // Lộc: excess off warning
  assert.ok(res.employeeSummaries[3].warnings.includes('EXCESS_OFF'));

  // Night counts
  assert.equal(res.dailyNightCounts[0], 2);
  assert.equal(res.dailyNightCounts[1], 1);
  assert.equal(res.stats.nightMismatchDays, 6); // days 1..6 != 2
});

test('evaluateWeek calculates NB carry-over redemption and flags negative NB balance', () => {
  const employees = [
    { id: 1, fullName: 'Phương', shortName: 'Phương', canWorkDay: true, canWorkNight: true, targetDayShifts: 6, initialNbBalance: 0 },
    { id: 2, fullName: 'Lâm', shortName: 'Lâm', canWorkDay: true, canWorkNight: true, targetDayShifts: 6, initialNbBalance: 0 }
  ];

  const dayGrid = {
    // 5 WORK + 1 OFF + 1 NB -> consumes 1 NB cleanly (opening=1 -> closing=0)
    1: {
      0: { status: 'WORK' }, 1: { status: 'OFF' }, 2: { status: 'NB' },
      3: { status: 'WORK' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'WORK' }
    },
    // 5 WORK + 1 OFF + 1 NB -> overdraws NB (opening=0 -> closing=-1)
    2: {
      0: { status: 'WORK' }, 1: { status: 'OFF' }, 2: { status: 'NB' },
      3: { status: 'WORK' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'WORK' }
    }
  };

  const res = evaluateWeek({
    employees,
    dayGrid,
    nightGrid: {},
    openingNbByEmployee: { 1: 1, 2: 0 },
    nightShiftTarget: 0
  });

  assert.equal(res.employeeSummaries[1].summaryLabel, '5 + 1NB');
  assert.equal(res.employeeSummaries[1].closingNb, 0);
  assert.equal(res.employeeSummaries[1].warnings.includes('NEGATIVE_NB'), false);

  assert.equal(res.employeeSummaries[2].closingNb, -1);
  assert.equal(res.employeeSummaries[2].warnings.includes('NEGATIVE_NB'), true);
  assert.equal(res.stats.negativeNbCount, 1);
});

test('FR-011: evaluateWeek flags PAIR_SAME_DAY_OFF when constrained pair shares OFF, NB, or LEAVE', () => {
  const employees = [
    { id: 19, fullName: 'Mỹ', shortName: 'Mỹ', canWorkDay: true, canWorkNight: false, targetDayShifts: 6, initialNbBalance: 0 },
    { id: 25, fullName: 'Châu', shortName: 'Châu', canWorkDay: true, canWorkNight: false, targetDayShifts: 6, initialNbBalance: 1 }
  ];
  const constraints = [
    { id: 1, employeeAId: 19, employeeBId: 25, employeeAName: 'Mỹ', employeeBName: 'Châu', ruleType: 'NO_SAME_DAY_OFF', active: true }
  ];

  // Mỹ takes OFF on Wed (2), Châu takes NB on Wed (2) -> conflict!
  const dayGrid = {
    19: { 0: { status: 'WORK' }, 1: { status: 'WORK' }, 2: { status: 'OFF' }, 3: { status: 'WORK' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'WORK' } },
    25: { 0: { status: 'WORK' }, 1: { status: 'WORK' }, 2: { status: 'NB' }, 3: { status: 'OFF' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'WORK' } }
  };

  const res = evaluateWeek({ employees, dayGrid, nightGrid: {}, constraints, nightShiftTarget: 0 });
  assert.equal(res.stats.pairConflictCount, 1);
  assert.equal(res.employeeSummaries[19].pairConflictDays[2][0].partnerName, 'Châu');
  assert.equal(res.employeeSummaries[25].pairConflictDays[2][0].partnerName, 'Mỹ');
  assert.ok(res.warnings.some((w) => w.code === 'PAIR_SAME_DAY_OFF' && w.dayIndex === 2));
});

test('FR-012: evaluateWeek counts annual leave across weeks (default 13/year) and warns when exceeded', () => {
  const employees = [
    { id: 1, fullName: 'Quyên', shortName: 'Quyên', canWorkDay: true, canWorkNight: false, targetDayShifts: 6, initialNbBalance: 0, annualLeaveQuota: 13, initialLeaveUsed: 0 },
    { id: 2, fullName: 'Giang', shortName: 'Giang', canWorkDay: true, canWorkNight: false, targetDayShifts: 6, initialNbBalance: 0, annualLeaveQuota: 13, initialLeaveUsed: 1 }
  ];

  // Quyên: 11 days in other weeks + 3 days this week = 14/13 -> EXCEEDED by 1!
  // Giang: 1 initial + 10 other weeks + 2 this week = 13/13 -> AT LIMIT (not exceeded)
  const dayGrid = {
    1: { 0: { status: 'LEAVE' }, 1: { status: 'LEAVE' }, 2: { status: 'LEAVE' }, 3: { status: 'WORK' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'OFF' } },
    2: { 0: { status: 'LEAVE' }, 1: { status: 'LEAVE' }, 2: { status: 'WORK' }, 3: { status: 'WORK' }, 4: { status: 'WORK' }, 5: { status: 'WORK' }, 6: { status: 'WORK' } }
  };

  const res = evaluateWeek({
    employees,
    dayGrid,
    nightGrid: {},
    annualLeaveOtherWeeksByEmployee: { 1: 11, 2: 10 },
    leaveYear: 2026,
    nightShiftTarget: 0
  });

  assert.equal(res.leaveYear, 2026);
  assert.equal(res.employeeSummaries[1].annualLeaveUsedTotal, 14);
  assert.equal(res.employeeSummaries[1].annualLeaveRemaining, -1);
  assert.equal(res.employeeSummaries[1].isLeaveExceeded, true);
  assert.ok(res.employeeSummaries[1].warnings.includes('LEAVE_QUOTA_EXCEEDED'));

  assert.equal(res.employeeSummaries[2].annualLeaveUsedTotal, 13);
  assert.equal(res.employeeSummaries[2].annualLeaveRemaining, 0);
  assert.equal(res.employeeSummaries[2].isLeaveExceeded, false);

  assert.equal(res.stats.leaveExceededCount, 1);
  assert.ok(res.warnings.some((w) => w.code === 'LEAVE_QUOTA_EXCEEDED' && w.employeeId === 1));
});
