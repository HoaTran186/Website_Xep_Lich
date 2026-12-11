import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createDatabase } from '../../src/db/database.js';
import { seedDatabaseIfEmpty, SAMPLE_WEEK_START } from '../../src/db/seed-data.js';
import { ScheduleRepository } from '../../src/db/repository.js';

test('Integration E2E: multi-week SQLite persistence, full-week NB accrual -> next week redemption -> consecutive accrual -> latency < 500ms', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'weekly-roster-db-'));
  const dbPath = path.join(tmpDir, 'schedule.db');

  try {
    const db = createDatabase(dbPath);
    const seededFirst = seedDatabaseIfEmpty(db);
    const seededSecond = seedDatabaseIfEmpty(db);
    assert.equal(seededFirst, true);
    assert.equal(seededSecond, false); // Idempotent

    const repo = new ScheduleRepository(db);

    // 1. Verify sample week 2026-12-07 matches PDF counts & has 0 pair conflicts across the 3 default constraints
    const w1 = repo.getWeekRoster(SAMPLE_WEEK_START);
    assert.equal(w1.constraints.length, 3);
    assert.equal(w1.evaluation.stats.pairConflictCount, 0);
    const dong = w1.employees.find((e) => e.fullName === 'Đồng');
    const tu = w1.employees.find((e) => e.fullName === 'Tú');
    const quyen = w1.employees.find((e) => e.fullName === 'Quyên');
    const my = w1.employees.find((e) => e.fullName === 'Mỹ');
    const chau = w1.employees.find((e) => e.fullName === 'Châu');

    assert.equal(w1.evaluation.employeeSummaries[dong.id].summaryLabel, '7');
    assert.equal(w1.evaluation.employeeSummaries[dong.id].closingNb, 1);
    assert.equal(w1.evaluation.employeeSummaries[tu.id].summaryLabel, '5 + 1NB');
    assert.equal(w1.evaluation.employeeSummaries[tu.id].closingNb, 0);
    assert.equal(w1.evaluation.employeeSummaries[quyen.id].summaryLabel, '3 + 3 P');

    // 2. Next week 2026-12-14 automatically opens with Đồng = 1 NB
    const w2Before = repo.getWeekRoster('2026-12-14');
    assert.equal(w2Before.evaluation.employeeSummaries[dong.id].openingNb, 1);

    // 3. Auto-generate W2 and verify 0 pair conflicts + latency (SC-003 < 500ms)
    const t0 = performance.now();
    const w2Auto = repo.autoGenerateWeek('2026-12-14', {
      preserveSpecialCells: true,
      autoUseNb: true,
      avoidWeekendOff: true,
      nightShiftTarget: 2
    });
    const genElapsed = performance.now() - t0;
    assert.ok(genElapsed < 500, `Expected autoGenerateWeek < 500ms, got ${genElapsed}ms`);
    assert.equal(w2Auto.evaluation.stats.pairConflictCount, 0);

    // Manually set Mỹ and Châu both OFF on Monday (0) -> must immediately report PAIR_SAME_DAY_OFF
    const w2Conflict = repo.batchUpsertCells('2026-12-14', [
      { employeeId: my.id, dayIndex: 0, shiftType: 'DAY', status: 'OFF' },
      { employeeId: chau.id, dayIndex: 0, shiftType: 'DAY', status: 'OFF' }
    ]);
    assert.ok(w2Conflict.evaluation.stats.pairConflictCount >= 1);
    assert.ok(w2Conflict.evaluation.warnings.some((w) => w.code === 'PAIR_SAME_DAY_OFF'));

    // Đồng used 1 NB in W2 -> 5 + 1NB and closingNb == 0
    assert.equal(w2Auto.evaluation.employeeSummaries[dong.id].summaryLabel, '5 + 1NB');
    assert.equal(w2Auto.evaluation.employeeSummaries[dong.id].closingNb, 0);

    // 4. Override Đồng in W2 back to full 7/7 -> consecutive accrual -> W3 opens with 2 NB!
    repo.batchUpsertCells(
      '2026-12-14',
      [0, 1, 2, 3, 4, 5, 6].map((dayIndex) => ({
        employeeId: dong.id,
        dayIndex,
        shiftType: 'DAY',
        status: 'WORK'
      }))
    );
    const w3 = repo.getWeekRoster('2026-12-21');
    assert.equal(w3.evaluation.employeeSummaries[dong.id].openingNb, 2);

    // 5. Reopen SQLite file from disk to verify durability
    db.close();
    const db2 = createDatabase(dbPath);
    const repo2 = new ScheduleRepository(db2);
    const tRead = performance.now();
    const w3Reloaded = repo2.getWeekRoster('2026-12-21');
    const readElapsed = performance.now() - tRead;
    assert.ok(readElapsed < 500, `Expected getWeekRoster < 500ms, got ${readElapsed}ms`);
    assert.equal(w3Reloaded.evaluation.employeeSummaries[dong.id].openingNb, 2);

    // 6. Verify FR-012 multi-week annual leave counting across 2026 vs fresh reset in 2027
    // Quyên has 3 P in 2026-12-07; add 6 P in 2026-11-30 and 5 P in 2026-12-21 -> 14/13 in 2026!
    repo2.batchUpsertCells(
      '2026-11-30',
      [0, 1, 2, 3, 4, 5].map((dayIndex) => ({
        employeeId: quyen.id,
        dayIndex,
        shiftType: 'DAY',
        status: 'LEAVE'
      }))
    );
    repo2.batchUpsertCells(
      '2026-12-21',
      [0, 1, 2, 3, 4].map((dayIndex) => ({
        employeeId: quyen.id,
        dayIndex,
        shiftType: 'DAY',
        status: 'LEAVE'
      }))
    );

    const w2026 = repo2.getWeekRoster('2026-12-21');
    assert.equal(w2026.evaluation.employeeSummaries[quyen.id].annualLeaveUsedTotal, 14);
    assert.equal(w2026.evaluation.employeeSummaries[quyen.id].annualLeaveRemaining, -1);
    assert.equal(w2026.evaluation.employeeSummaries[quyen.id].isLeaveExceeded, true);
    assert.equal(w2026.evaluation.stats.leaveExceededCount, 1);

    // New calendar year 2027 resets annual leave count to 0/13
    const w2027 = repo2.getWeekRoster('2027-01-04');
    assert.equal(w2027.evaluation.leaveYear, 2027);
    assert.equal(w2027.evaluation.employeeSummaries[quyen.id].annualLeaveUsedTotal, 0);
    assert.equal(w2027.evaluation.employeeSummaries[quyen.id].annualLeaveRemaining, 13);
    assert.equal(w2027.evaluation.employeeSummaries[quyen.id].isLeaveExceeded, false);

    db2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
