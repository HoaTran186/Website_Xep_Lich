import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../../src/db/database.js';
import { seedDatabaseIfEmpty, SAMPLE_WEEK_START } from '../../src/db/seed-data.js';
import { ScheduleRepository } from '../../src/db/repository.js';
import { createApp } from '../../src/app.js';

async function withTestServer(fn) {
  const db = createDatabase(':memory:');
  seedDatabaseIfEmpty(db);
  const repository = new ScheduleRepository(db);
  const app = createApp({ repository, frontendDistDir: null });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}

test('Contract: GET /api/health & seeded sample week 2026-12-07', async () => {
  await withTestServer(async (baseUrl) => {
    const h = await fetch(`${baseUrl}/api/health`);
    assert.equal(h.status, 200);
    const health = await h.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.dbReady, true);
    assert.equal(health.storage, 'local-sqlite');

    const w = await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`);
    assert.equal(w.status, 200);
    const data = await w.json();
    assert.equal(data.weekStart, SAMPLE_WEEK_START);
    assert.equal(data.employees.length, 33);
    assert.deepEqual(data.meta.dayLabels, { 1: 'SH ST', 5: 'SH ST' });
    assert.deepEqual(data.evaluation.dailyNightCounts, [2, 2, 2, 2, 2, 2, 2]);
    assert.equal(data.evaluation.stats.fullWeekCount, 5);
  });
});

test('Contract: Employees CRUD endpoints (POST/GET/PATCH/DELETE) and validation', async () => {
  await withTestServer(async (baseUrl) => {
    const bad = await fetch(`${baseUrl}/api/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: '   ' })
    });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error.code, 'VALIDATION_ERROR');

    const createdRes = await fetch(`${baseUrl}/api/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Hoàng Nam',
        shortName: 'Nam',
        canWorkNight: true,
        canDoDat: true,
        targetDayShifts: 6
      })
    });
    assert.equal(createdRes.status, 201);
    const { employee } = await createdRes.json();
    assert.equal(employee.shortName, 'Nam');
    assert.equal(employee.canWorkNight, true);

    const patchRes = await fetch(`${baseUrl}/api/employees/${employee.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shortName: 'H.Nam', canWorkNight: false })
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()).employee;
    assert.equal(patched.shortName, 'H.Nam');
    assert.equal(patched.canWorkNight, false);

    const delRes = await fetch(`${baseUrl}/api/employees/${employee.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    const missingRes = await fetch(`${baseUrl}/api/employees/999999`, { method: 'DELETE' });
    assert.equal(missingRes.status, 404);
  });
});

test('Contract: PUT /api/weeks/:weekStart/cells, PATCH meta, POST auto-generate & copy-from', async () => {
  await withTestServer(async (baseUrl) => {
    // Update single cell + validate bad status
    const badCell = await fetch(`${baseUrl}/api/weeks/2026-12-14/cells`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: [{ employeeId: 2, dayIndex: 0, shiftType: 'DAY', status: 'INVALID' }]
      })
    });
    assert.equal(badCell.status, 400);

    // Auto-generate next week 2026-12-14
    const genRes = await fetch(`${baseUrl}/api/weeks/2026-12-14/auto-generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autoUseNb: true, avoidWeekendOff: true, nightShiftTarget: 2 })
    });
    assert.equal(genRes.status, 200);
    const genData = await genRes.json();
    assert.ok(genData.evaluation.stats.weekendOffCount <= 2);
    assert.equal(genData.generationSummary.autoNbAssignedCount, 5);
    assert.deepEqual(genData.evaluation.dailyNightCounts, [2, 2, 2, 2, 2, 2, 2]);

    // Update week meta
    const metaRes = await fetch(`${baseUrl}/api/weeks/2026-12-14/meta`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Ghi chú tuần mới', dayLabels: { 1: 'SH ST' } })
    });
    assert.equal(metaRes.status, 200);
    const metaData = await metaRes.json();
    assert.equal(metaData.meta.notes, 'Ghi chú tuần mới');
    assert.deepEqual(metaData.meta.dayLabels, { 1: 'SH ST' });

    // Copy 2026-12-07 into 2026-12-21
    const copyRes = await fetch(`${baseUrl}/api/weeks/2026-12-21/copy-from`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceWeekStart: SAMPLE_WEEK_START })
    });
    assert.equal(copyRes.status, 200);
    const copied = await copyRes.json();
    assert.equal(copied.evaluation.stats.fullWeekCount, 5);
  });
});

test('Contract FR-011: seeded 3 default pair constraints & /api/constraints CRUD', async () => {
  await withTestServer(async (baseUrl) => {
    const listRes = await fetch(`${baseUrl}/api/constraints`);
    assert.equal(listRes.status, 200);
    const { constraints } = await listRes.json();
    assert.equal(constraints.length, 3);

    const pairNames = constraints.map((c) => `${c.employeeAName}↔${c.employeeBName}`).sort();
    assert.deepEqual(pairNames, [
      'Mỹ↔Châu',
      'Thanh Sơn↔Trọng Duy',
      'Trọng Duy↔Hữu Hòa'
    ]);

    // Duplicate pair -> 409
    const dupRes = await fetch(`${baseUrl}/api/constraints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeAId: constraints[0].employeeBId,
        employeeBId: constraints[0].employeeAId
      })
    });
    assert.equal(dupRes.status, 409);

    // Same employee -> 400
    const sameRes = await fetch(`${baseUrl}/api/constraints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeAId: 1, employeeBId: 1 })
    });
    assert.equal(sameRes.status, 400);

    // Create new pair -> toggle -> delete
    const createRes = await fetch(`${baseUrl}/api/constraints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeAId: 2, employeeBId: 3, note: 'Test pair' })
    });
    assert.equal(createRes.status, 201);
    const { constraint } = await createRes.json();

    const patchRes = await fetch(`${baseUrl}/api/constraints/${constraint.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: false })
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).constraint.active, false);

    const delRes = await fetch(`${baseUrl}/api/constraints/${constraint.id}`, {
      method: 'DELETE'
    });
    assert.equal(delRes.status, 200);
  });
});

test('Contract FR-012: annual leave quota defaults to 13, persists via employee PATCH, and triggers LEAVE_QUOTA_EXCEEDED over 13', async () => {
  await withTestServer(async (baseUrl) => {
    const w1Res = await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`);
    const w1 = await w1Res.json();
    const quyen = w1.employees.find((e) => e.fullName === 'Quyên');
    assert.equal(quyen.annualLeaveQuota, 13);
    assert.equal(w1.evaluation.employeeSummaries[quyen.id].annualLeaveUsedTotal, 3);
    assert.equal(w1.evaluation.employeeSummaries[quyen.id].annualLeaveRemaining, 10);
    assert.equal(w1.evaluation.employeeSummaries[quyen.id].isLeaveExceeded, false);

    // Simulate Quyên already used 11 leave days earlier in 2026 -> 11 + 3 = 14/13 -> exceeded!
    const patchRes = await fetch(`${baseUrl}/api/employees/${quyen.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initialLeaveUsed: 11 })
    });
    assert.equal(patchRes.status, 200);

    const w1After = await (await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`)).json();
    assert.equal(w1After.evaluation.employeeSummaries[quyen.id].annualLeaveUsedTotal, 14);
    assert.equal(w1After.evaluation.employeeSummaries[quyen.id].isLeaveExceeded, true);
    assert.equal(w1After.evaluation.stats.leaveExceededCount, 1);
  });
});

test('Contract FR-013: 4 employee groups are seeded accurately and DAT is rejected for NV văn phòng & Nhóm Chi–Diệp/Thúy', async () => {
  await withTestServer(async (baseUrl) => {
    const w1 = await (await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`)).json();
    assert.equal(w1.groups.length, 4);

    const byName = (name) => w1.employees.find((e) => e.fullName === name);

    // Group 1: Nghĩa -> T Anh 97 (8 employees, GV_DAT, canDoDat = true)
    const g1 = w1.employees.filter((e) => e.departmentGroup === 'GV_DAT');
    assert.equal(g1.length, 8);
    assert.equal(g1[0].fullName, 'Nghĩa');
    assert.equal(g1[g1.length - 1].fullName, 'T Anh 97');
    assert.ok(g1.every((e) => e.canDoDat === true));

    // Group 2: Tú -> Quý (7 employees, GV_SAN, canDoDat = true)
    const g2 = w1.employees.filter((e) => e.departmentGroup === 'GV_SAN');
    assert.equal(g2.length, 7);
    assert.equal(g2[0].fullName, 'Tú');
    assert.equal(g2[g2.length - 1].fullName, 'Quý');
    assert.ok(g2.every((e) => e.canDoDat === true));

    // Group 3: Lâm -> Tuấn Duy (13 employees, NV_VAN_PHONG, canDoDat = false)
    const g3 = w1.employees.filter((e) => e.departmentGroup === 'NV_VAN_PHONG');
    assert.equal(g3.length, 13);
    assert.equal(g3[0].fullName, 'Lâm');
    assert.equal(g3[g3.length - 1].fullName, 'Tuấn Duy');
    assert.ok(g3.every((e) => e.canDoDat === false));

    // Group 4: Chi -> Diệp/Thúy (5 employees, NV_HO_TRO, canDoDat = false)
    const g4 = w1.employees.filter((e) => e.departmentGroup === 'NV_HO_TRO');
    assert.equal(g4.length, 5);
    assert.equal(g4[0].fullName, 'Chi');
    assert.equal(g4[g4.length - 1].fullName, 'Diệp/Thúy');
    assert.ok(g4.every((e) => e.canDoDat === false));

    // Assigning DAT to Quý (GV_SAN) succeeds (200)
    const okDat = await fetch(`${baseUrl}/api/weeks/2026-12-14/cells`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: [{ employeeId: byName('Quý').id, dayIndex: 0, shiftType: 'DAY', status: 'DAT' }]
      })
    });
    assert.equal(okDat.status, 200);

    // Assigning DAT to Lâm (NV_VAN_PHONG) -> rejected 400 VALIDATION_ERROR
    const rejectOffice = await fetch(`${baseUrl}/api/weeks/2026-12-14/cells`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: [{ employeeId: byName('Lâm').id, dayIndex: 0, shiftType: 'DAY', status: 'DAT' }]
      })
    });
    assert.equal(rejectOffice.status, 400);
    assert.equal((await rejectOffice.json()).error.code, 'VALIDATION_ERROR');

    // Assigning DAT to Chi (NV_HO_TRO) -> rejected 400 VALIDATION_ERROR
    const rejectSep = await fetch(`${baseUrl}/api/weeks/2026-12-14/cells`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: [{ employeeId: byName('Chi').id, dayIndex: 0, shiftType: 'DAY', status: 'DAT' }]
      })
    });
    assert.equal(rejectSep.status, 400);
  });
});

test('Contract FR-014: GET /api/weeks/:weekStart/export/pdf returns valid single-page PDF binary', async () => {
  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}/export/pdf`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.ok(
      res.headers.get('content-disposition')?.includes(`Lich_Truc_Tuan_${SAMPLE_WEEK_START}.pdf`)
    );

    const buf = Buffer.from(await res.arrayBuffer());
    assert.ok(buf.length > 5000, `Expected substantial PDF size, got ${buf.length} bytes`);
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
    // Confirm single-page output (/Count 1)
    const rawLatin1 = buf.toString('latin1');
    assert.ok(rawLatin1.includes('/Count 1'));
    // System-only columns (Quỹ NB, Phép năm) must never be drawn in exported PDF
    assert.equal(rawLatin1.includes('0/13'), false);
  });
});

test('Contract FR-015: POST /api/weeks/:weekStart/exam-day fills Groups 1-3 + Diệp/Thúy (exempting other Group 4 / Vincom staff) and auto-generate respects examDays', async () => {
  await withTestServer(async (baseUrl) => {
    // Enable Sát hạch on empty week 2026-12-14 Tuesday (dayIndex 1)
    const examRes = await fetch(`${baseUrl}/api/weeks/2026-12-14/exam-day`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dayIndex: 1, enabled: true, label: 'SH ST' })
    });
    assert.equal(examRes.status, 200);
    const examData = await examRes.json();
    // 28 Groups 1-3 (minus Vân already default WORK on Tue = 27) + Diệp/Thúy on day 1 & day 0 = 29 newly filled cells
    assert.equal(examData.autoFilledCount, 29);
    assert.equal(examData.evaluation.dailyDayActiveCounts[1], 29);
    const byName = (name) => examData.employees.find((e) => e.fullName === name);
    const diepThuy = byName('Diệp/Thúy');
    assert.equal(examData.dayGrid[diepThuy.id]?.['0']?.status, 'WORK');
    assert.equal(examData.dayGrid[diepThuy.id]?.['1']?.status, 'WORK');
    // Other Group 4 (Nhóm Vincom) members remain untouched
    for (const exemptName of ['Chi', 'Quyên', 'Giang', 'Ngân']) {
      assert.equal(examData.dayGrid[byName(exemptName).id]?.['1'], undefined);
    }
    assert.equal(examData.meta.dayLabels['1'], 'SH ST');
    assert.deepEqual(examData.meta.examDays, [1]);

    // Auto-generate week 2026-12-21 with examDays [1, 5] -> all 29 required staff WORK on both days, 0 examDayOff
    const genRes = await fetch(`${baseUrl}/api/weeks/2026-12-21/auto-generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ examDays: [1, 5], avoidWeekendOff: true, nightShiftTarget: 2 })
    });
    assert.equal(genRes.status, 200);
    const genData = await genRes.json();
    for (const emp of genData.employees) {
      const isExemptGroup4 =
        emp.departmentGroup === 'NV_HO_TRO' && emp.fullName !== 'Diệp/Thúy';
      if (!isExemptGroup4) {
        assert.equal(genData.dayGrid[emp.id]?.['1']?.status, 'WORK');
        assert.equal(genData.dayGrid[emp.id]?.['5']?.status, 'WORK');
      }
    }
    assert.equal(genData.evaluation.stats.examDayOffCount, 0);
    assert.equal(genData.evaluation.stats.pairConflictCount, 0);
  });
});

test('Contract FR-016: Sát hạch Cao Đẳng (SH CĐ) fills exact 13 required staff (Group 2 sân + CNTT + Cantin Mỹ/Uyên) and scopes warnings', async () => {
  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/weeks/2026-12-14/exam-day`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dayIndex: 2, enabled: true, examType: 'COLLEGE', label: 'SH CĐ' })
    });
    assert.equal(res.status, 200);
    const data = await res.json();

    // 14 (Nghĩa + Group 2 sân + CNTT + Cantin) + Diệp/Thúy on day 2 & day 1 (day before) = 16 cells
    assert.equal(data.autoFilledCount, 16);
    assert.equal(data.meta.dayLabels['2'], 'SH CĐ');
    assert.equal(data.meta.examDayTypes['2'], 'COLLEGE');

    const byName = (name) => data.employees.find((e) => e.fullName === name);
    const mustWork = [
      'Nghĩa',
      'Tú', 'Thức', 'Lộc', 'Thanh Duy', 'Kiệt', 'Hoàng Duy', 'Quý',
      'Thanh Sơn', 'Hữu Hòa', 'Trọng Duy', 'Trúc',
      'Mỹ', 'Uyên', 'Diệp/Thúy'
    ];
    for (const name of mustWork) {
      const emp = byName(name);
      assert.equal(data.dayGrid[emp.id]?.['2']?.status, 'WORK', `Expected ${name} to be WORK on SH CĐ`);
    }
    // Diệp/Thúy ALSO auto-scheduled on the day before (day 1)
    assert.equal(data.dayGrid[byName('Diệp/Thúy').id]?.['1']?.status, 'WORK');

    // Non-required staff should remain untouched on empty week
    for (const other of ['Đồng', 'Lâm', 'Châu', 'Chi']) {
      const emp = byName(other);
      assert.equal(data.dayGrid[emp.id]?.['2'], undefined, `Expected ${other} untouched on SH CĐ`);
    }

    // Setting Mỹ (required Cantin) OFF on SH CĐ triggers EXAM_DAY_OFF; setting Lâm OFF does NOT
    const warnRes = await fetch(`${baseUrl}/api/weeks/2026-12-14/cells`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: [
          { employeeId: byName('Mỹ').id, dayIndex: 2, shiftType: 'DAY', status: 'OFF' },
          { employeeId: byName('Lâm').id, dayIndex: 2, shiftType: 'DAY', status: 'OFF' }
        ]
      })
    });
    const warnData = await warnRes.json();
    assert.equal(warnData.evaluation.stats.examDayOffCount, 1);
    assert.ok(
      warnData.evaluation.warnings.some(
        (w) => w.code === 'EXAM_DAY_OFF' && w.employeeId === byName('Mỹ').id
      )
    );
  });
});

test('Contract FR-017: KTM fills Group 1 (8) + Group 2 (7) + Group 3 (13) + Diệp/Thúy on day & day-before (30 cells) and warns on prep-day OFF', async () => {
  await withTestServer(async (baseUrl) => {
    // Enable KTM on Thursday (dayIndex 3) of empty week 2026-12-14
    const res = await fetch(`${baseUrl}/api/weeks/2026-12-14/exam-day`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dayIndex: 3, enabled: true, examType: 'KTM', label: 'KTM' })
    });
    assert.equal(res.status, 200);
    const data = await res.json();

    // 8 (GV_DAT) + 7 (GV_SAN) + 12 other (NV_VAN_PHONG; Vân already defaults to Mon–Sat WORK) + Diệp/Thúy on day 3 & day 2 = 29 newly filled cells
    assert.equal(data.autoFilledCount, 29);
    assert.equal(data.meta.dayLabels['3'], 'KTM');
    assert.equal(data.meta.examDayTypes['3'], 'KTM');

    const byName = (name) => data.employees.find((e) => e.fullName === name);
    for (const emp of data.employees) {
      if (
        emp.departmentGroup === 'GV_DAT' ||
        emp.departmentGroup === 'GV_SAN' ||
        emp.departmentGroup === 'NV_VAN_PHONG'
      ) {
        assert.equal(data.dayGrid[emp.id]?.['3']?.status, 'WORK', `${emp.fullName} must work on KTM`);
      }
    }

    // Diệp/Thúy works BOTH day 2 (prep day before KTM) and day 3 (KTM day)
    const diepThuy = byName('Diệp/Thúy');
    assert.equal(data.dayGrid[diepThuy.id]?.['2']?.status, 'WORK');
    assert.equal(data.dayGrid[diepThuy.id]?.['3']?.status, 'WORK');

    // Other Group 4 staff (Chi, Quyên, Giang, Ngân) remain untouched on KTM
    assert.equal(data.dayGrid[byName('Chi').id]?.['3'], undefined);
    assert.equal(data.dayGrid[byName('Giang').id]?.['3'], undefined);

    // Turning Diệp/Thúy OFF on day 2 (prep day before KTM) triggers EXAM_DAY_OFF warning
    const warnRes = await fetch(`${baseUrl}/api/weeks/2026-12-14/cells`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: [{ employeeId: diepThuy.id, dayIndex: 2, shiftType: 'DAY', status: 'OFF' }]
      })
    });
    const warnData = await warnRes.json();
    assert.equal(warnData.evaluation.stats.examDayOffCount, 1);
    assert.ok(
      warnData.evaluation.warnings.some(
        (w) => w.code === 'EXAM_DAY_OFF' && w.employeeId === diepThuy.id && w.dayIndex === 2
      )
    );
  });
});

test('Contract FR-018: Đồng defaults to full 7/7 night shifts on new weeks, persists on edit, allows manual toggle off, and stays 7/7 on auto-generate', async () => {
  await withTestServer(async (baseUrl) => {
    // 1. Brand-new unsaved week 2027-02-01 immediately previews Đồng 7/7 nights
    const newWeek = await (await fetch(`${baseUrl}/api/weeks/2027-02-01`)).json();
    const dong = newWeek.employees.find((e) => e.fullName === 'Đồng');
    assert.equal(dong.defaultFullNight, true);
    assert.equal(newWeek.evaluation.employeeSummaries[dong.id].nightWorked, 7);
    assert.deepEqual(newWeek.evaluation.dailyNightCounts, [1, 1, 1, 1, 1, 1, 1]);

    // 2. Editing a single DAY cell persists Đồng's 7 default night shifts cleanly
    const afterDayEdit = await (
      await fetch(`${baseUrl}/api/weeks/2027-02-01/cells`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: [{ employeeId: dong.id, dayIndex: 0, shiftType: 'DAY', status: 'WORK' }]
        })
      })
    ).json();
    assert.equal(afterDayEdit.evaluation.employeeSummaries[dong.id].nightWorked, 7);

    // 3. Manual override turning off Tuesday night reduces Đồng to 6 nights
    const afterOff = await (
      await fetch(`${baseUrl}/api/weeks/2027-02-01/cells`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: [{ employeeId: dong.id, dayIndex: 1, shiftType: 'NIGHT', status: 'NONE' }]
        })
      })
    ).json();
    assert.equal(afterOff.evaluation.employeeSummaries[dong.id].nightWorked, 6);

    // 4. Auto-generate restores Đồng to 7/7 nights and meets SL trực = 2 every day
    const afterAuto = await (
      await fetch(`${baseUrl}/api/weeks/2027-02-01/auto-generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nightShiftTarget: 2 })
      })
    ).json();
    assert.equal(afterAuto.evaluation.employeeSummaries[dong.id].nightWorked, 7);
    assert.deepEqual(afterAuto.evaluation.dailyNightCounts, [2, 2, 2, 2, 2, 2, 2]);
  });
});

test('Contract FR-019: Vân has fixedOffDay = 6 (CN), defaults to Mon-Sat WORK + Sun OFF on new/cleared weeks and auto-generate with no weekend warning, still warns on Saturday OFF', async () => {
  await withTestServer(async (baseUrl) => {
    // 1. Brand-new unsaved week 2027-02-15 immediately previews Vân Mon-Sat WORK + Sun OFF
    const preview = await (await fetch(`${baseUrl}/api/weeks/2027-02-15`)).json();
    const van = preview.employees.find((e) => e.fullName === 'Vân');
    assert.equal(van.fixedOffDay, 6);
    for (let d = 0; d <= 5; d++) {
      assert.equal(preview.dayGrid[van.id][String(d)].status, 'WORK');
    }
    assert.equal(preview.dayGrid[van.id]['6'].status, 'OFF');
    assert.equal(preview.evaluation.employeeSummaries[van.id].dayWorked, 6);
    assert.equal(preview.evaluation.stats.weekendOffCount, 0);

    // 2. Editing another employee's cell persists Vân's default Mon-Sat WORK + Sun OFF
    const lam = preview.employees.find((e) => e.fullName === 'Lâm');
    const afterOtherEdit = await (
      await fetch(`${baseUrl}/api/weeks/2027-02-15/cells`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: [{ employeeId: lam.id, dayIndex: 0, shiftType: 'DAY', status: 'WORK' }]
        })
      })
    ).json();
    assert.equal(afterOtherEdit.evaluation.employeeSummaries[van.id].dayWorked, 6);
    assert.equal(afterOtherEdit.dayGrid[van.id]['6'].status, 'OFF');

    // 3. Auto-generate also schedules Vân Mon-Sat WORK + Sun OFF with 0 weekend warnings
    const genRes = await fetch(`${baseUrl}/api/weeks/2027-02-08/auto-generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avoidWeekendOff: true, nightShiftTarget: 2 })
    });
    assert.equal(genRes.status, 200);
    const data = await genRes.json();

    for (let d = 0; d <= 5; d++) {
      assert.equal(data.dayGrid[van.id][String(d)].status, 'WORK');
    }
    assert.equal(data.dayGrid[van.id]['6'].status, 'OFF');
    assert.equal(data.evaluation.employeeSummaries[van.id].weekendOffDays.length, 0);
    assert.ok(data.evaluation.stats.weekendOffCount <= 2);

    // 4. Manually setting Vân OFF on Saturday (day 5 != fixedOffDay 6) still warns WEEKEND_OFF
    const satOff = await (
      await fetch(`${baseUrl}/api/weeks/2027-02-08/cells`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: [{ employeeId: van.id, dayIndex: 5, shiftType: 'DAY', status: 'OFF' }]
        })
      })
    ).json();
    assert.equal(satOff.evaluation.stats.weekendOffCount, data.evaluation.stats.weekendOffCount + 1);
    assert.deepEqual(satOff.evaluation.employeeSummaries[van.id].weekendOffDays, [5]);
  });
});

test('Contract FR-020: GET/PATCH /api/groups persists renamed department groups into roster payload and validates input', async () => {
  await withTestServer(async (baseUrl) => {
    const initial = await (await fetch(`${baseUrl}/api/groups`)).json();
    assert.equal(initial.groups.length, 4);
    assert.equal(initial.groups[3].code, 'NV_HO_TRO');

    // Rename Group 4 (NV_HO_TRO)
    const patchRes = await fetch(`${baseUrl}/api/groups/NV_HO_TRO`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: 'Tổ Cantin & Hỗ trợ',
        description: 'Khu vực hỗ trợ chung'
      })
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.group.label, 'Tổ Cantin & Hỗ trợ');
    assert.equal(patched.group.shortLabel, 'Tổ Cantin & Hỗ trợ');
    assert.equal(patched.group.description, 'Khu vực hỗ trợ chung');
    assert.equal(patched.group.allowsDat, false);

    // Subsequent GET /api/weeks/:weekStart reflects the renamed group
    const roster = await (await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`)).json();
    const grp4 = roster.groups.find((g) => g.code === 'NV_HO_TRO');
    assert.equal(grp4.shortLabel, 'Tổ Cantin & Hỗ trợ');

    // Empty name returns 400; unknown group code returns 404
    const badRes = await fetch(`${baseUrl}/api/groups/NV_HO_TRO`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: '   ' })
    });
    assert.equal(badRes.status, 400);

    const notFoundRes = await fetch(`${baseUrl}/api/groups/UNKNOWN_CODE`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'ABC' })
    });
    assert.equal(notFoundRes.status, 404);
  });
});

test('Contract FR-022: POST /api/weeks/:weekStart/auto-generate with targetGroups=[NV_VAN_PHONG] schedules only Group 3 respecting all constraints and preserves other groups & night shifts', async () => {
  await withTestServer(async (baseUrl) => {
    const initial = await (await fetch(`${baseUrl}/api/weeks/2027-03-01`)).json();
    const nghia = initial.employees.find((e) => e.fullName === 'Nghĩa');
    const van = initial.employees.find((e) => e.fullName === 'Vân');
    const dong = initial.employees.find((e) => e.fullName === 'Đồng');

    // Manually put Nghĩa (Group 1) = DAT on Mon so we verify it is NOT overwritten
    await fetch(`${baseUrl}/api/weeks/2027-03-01/cells`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updates: [{ employeeId: nghia.id, dayIndex: 0, shiftType: 'DAY', status: 'DAT' }]
      })
    });

    const genRes = await fetch(`${baseUrl}/api/weeks/2027-03-01/auto-generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetGroups: ['NV_VAN_PHONG'],
        avoidWeekendOff: true,
        autoUseNb: true,
        preserveSpecialCells: true,
        generateNightShifts: false
      })
    });
    assert.equal(genRes.status, 200);
    const data = await genRes.json();

    assert.equal(data.generationSummary.dayEmployeesScheduled, 13);
    assert.deepEqual(data.generationSummary.targetGroups, ['NV_VAN_PHONG']);
    assert.equal(data.evaluation.stats.pairConflictCount, 0);
    assert.ok(data.evaluation.stats.weekendOffCount <= 2);

    // Group 1 (Nghĩa) untouched; Night shift (Đồng 7/7) untouched
    assert.equal(data.dayGrid[nghia.id]['0'].status, 'DAT');
    assert.equal(data.dayGrid[nghia.id]['1'], undefined);
    assert.equal(data.evaluation.employeeSummaries[dong.id].nightWorked, 7);

    // Group 3 balanced across Mon–Fri (12 flexible office staff => 2..3 off per weekday, max diff <= 1)
    const group3 = data.employees.filter((e) => e.departmentGroup === 'NV_VAN_PHONG');
    assert.equal(group3.length, 13);
    const monFriOffCounts = [0, 1, 2, 3, 4].map(
      (d) => group3.filter((e) => data.dayGrid[e.id]?.[String(d)]?.status === 'OFF').length
    );
    assert.ok(Math.max(...monFriOffCounts) - Math.min(...monFriOffCounts) <= 1);
    assert.equal(data.dayGrid[van.id]['6'].status, 'OFF');

    // Invalid targetGroups returns 400
    const badRes = await fetch(`${baseUrl}/api/weeks/2027-03-01/auto-generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetGroups: ['INVALID_GROUP'] })
    });
    assert.equal(badRes.status, 400);
  });
});

test('Contract FR-023 & FR-024: Undo restores cleared week 100%, and JSON Backup/Restore restores full database state', async () => {
  await withTestServer(async (baseUrl) => {
    // 1. Export full JSON backup of initial seeded state
    const exportRes = await fetch(`${baseUrl}/api/backup/export`);
    assert.equal(exportRes.status, 200);
    const backup = await exportRes.json();
    assert.equal(backup.version, 1);
    assert.equal(backup.data.employees.length, 33);
    assert.ok(backup.data.shiftAssignments.length > 100);

    // 2. Verify sample week 2026-12-07 before clearing
    const beforeClear = await (await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`)).json();
    const beforeDayCounts = [...beforeClear.evaluation.dailyDayActiveCounts];
    assert.ok(beforeDayCounts[0] > 20);

    // 3. Clear week -> daily counts drop to only default Vân (1 NV Mon-Sat)
    const cleared = await (
      await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}/shifts`, { method: 'DELETE' })
    ).json();
    assert.equal(cleared.undoCount, 1);
    assert.equal(cleared.evaluation.dailyDayActiveCounts[0], 1);

    // 4. Undo immediately restores 100% of original shifts
    const undone = await (
      await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}/undo`, { method: 'POST' })
    ).json();
    assert.deepEqual(undone.evaluation.dailyDayActiveCounts, beforeDayCounts);
    assert.equal(undone.undoCount, 0);

    // 5. Clear again, then restore from JSON backup -> restores 100% cleanly
    await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}/shifts`, { method: 'DELETE' });
    const restoreRes = await fetch(`${baseUrl}/api/backup/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(backup)
    });
    assert.equal(restoreRes.status, 200);
    const restoreBody = await restoreRes.json();
    assert.equal(restoreBody.restored, true);

    const afterRestore = await (await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`)).json();
    assert.deepEqual(afterRestore.evaluation.dailyDayActiveCounts, beforeDayCounts);
  });
});

test('Contract FR-025: Pre-scheduled monthly_events (SH ST / SH CĐ / KTM) automatically apply labels and required WORK cells when opening future weeks', async () => {
  await withTestServer(async (baseUrl) => {
    // 1. Pre-schedule 2027-04-07 (Wednesday = day 2 of week 2027-04-05) as KTM and 2027-04-09 (Friday = day 4) as SH ST
    const putKtm = await fetch(`${baseUrl}/api/monthly-events/2027-04-07`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'KTM', label: 'KTM' })
    });
    assert.equal(putKtm.status, 200);

    const putSh = await fetch(`${baseUrl}/api/monthly-events/2027-04-09`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'FULL', label: 'SH ST' })
    });
    assert.equal(putSh.status, 200);

    // 2. Open brand-new future week 2027-04-05 -> labels & required staff auto-applied!
    const weekRes = await (await fetch(`${baseUrl}/api/weeks/2027-04-05`)).json();
    assert.equal(weekRes.meta.dayLabels['2'], 'KTM');
    assert.equal(weekRes.meta.dayLabels['4'], 'SH ST');
    assert.equal(weekRes.meta.examDayTypes['2'], 'KTM');
    assert.equal(weekRes.meta.examDayTypes['4'], 'FULL');
    assert.equal(weekRes.evaluation.dailyDayActiveCounts[2], 29);
    assert.equal(weekRes.evaluation.dailyDayActiveCounts[4], 29);

    const diepThuy = weekRes.employees.find((e) => e.fullName === 'Diệp/Thúy');
    // Diệp/Thúy auto-scheduled on KTM (day 2), SH ST (day 4), AND prep days (day 1 & day 3)
    assert.equal(weekRes.dayGrid[diepThuy.id]['1'].status, 'WORK');
    assert.equal(weekRes.dayGrid[diepThuy.id]['2'].status, 'WORK');
    assert.equal(weekRes.dayGrid[diepThuy.id]['3'].status, 'WORK');
    assert.equal(weekRes.dayGrid[diepThuy.id]['4'].status, 'WORK');

    // 3. Delete 2027-04-07 event -> monthly list shrinks to 1 AND auto-filled WORK cells on day 2 are cleared back!
    const delRes = await (
      await fetch(`${baseUrl}/api/monthly-events/2027-04-07`, { method: 'DELETE' })
    ).json();
    assert.equal(delRes.deleted, true);
    assert.equal(delRes.events.length, 1);

    const weekAfterDel = await (await fetch(`${baseUrl}/api/weeks/2027-04-05`)).json();
    assert.equal(weekAfterDel.meta.dayLabels['2'], undefined);
    // Only Vân (fixedOffDay Sun -> Mon-Sat WORK) remains on day 2; all other 28 auto-filled WORK cells cleared!
    assert.equal(weekAfterDel.evaluation.dailyDayActiveCounts[2], 1);
    // Diệp/Thúy day 1 & day 2 cleared, while day 3 & day 4 remain WORK for SH ST on day 4
    assert.equal(weekAfterDel.dayGrid[diepThuy.id]['1'], undefined);
    assert.equal(weekAfterDel.dayGrid[diepThuy.id]['2'], undefined);
    assert.equal(weekAfterDel.dayGrid[diepThuy.id]['3'].status, 'WORK');
    assert.equal(weekAfterDel.dayGrid[diepThuy.id]['4'].status, 'WORK');
  });
});

test('Contract FR-026: Employee leave requests (/xin-nghi) apply on approval and are honored by auto-scheduler without pair conflicts', async () => {
  await withTestServer(async (baseUrl) => {
    const targetWeek = '2027-05-03'; // Monday 2027-05-03
    const wednesdayDate = '2027-05-05'; // dayIndex 2 (Thứ 4)

    const initialWeek = await (await fetch(`${baseUrl}/api/weeks/${targetWeek}`)).json();
    const my = initialWeek.employees.find((e) => e.fullName === 'Mỹ');
    const chau = initialWeek.employees.find((e) => e.fullName === 'Châu');
    assert.ok(my && chau);

    // 1. Employee Mỹ submits a weekday OFF request for Wednesday 2027-05-05
    const createRes = await fetch(`${baseUrl}/api/leave-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId: my.id,
        requestDate: wednesdayDate,
        requestType: 'OFF',
        reason: 'Có việc gia đình'
      })
    });
    assert.equal(createRes.status, 201);
    const { request: created } = await createRes.json();
    assert.equal(created.status, 'PENDING');
    assert.equal(created.weekStart, targetWeek);
    assert.equal(created.dayIndex, 2);

    // Week roster should report 1 pending leave request
    const weekWithPending = await (await fetch(`${baseUrl}/api/weeks/${targetWeek}`)).json();
    assert.equal(weekWithPending.pendingLeaveRequestCount, 1);

    // 2. Admin approves the request -> immediately writes OFF to Mỹ's Wednesday cell
    const approveRes = await fetch(`${baseUrl}/api/leave-requests/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'APPROVED', adminNote: 'Đồng ý' })
    });
    assert.equal(approveRes.status, 200);
    const { request: approved } = await approveRes.json();
    assert.equal(approved.status, 'APPROVED');

    const weekAfterApprove = await (await fetch(`${baseUrl}/api/weeks/${targetWeek}`)).json();
    assert.equal(weekAfterApprove.pendingLeaveRequestCount, 0);
    assert.equal(weekAfterApprove.dayGrid[my.id]['2'].status, 'OFF');
    // All other 6 days in that week are automatically filled as WORK for Mỹ!
    for (const d of ['0', '1', '3', '4', '5', '6']) {
      assert.equal(weekAfterApprove.dayGrid[my.id][d].status, 'WORK');
    }

    // 3. Run Group 3 auto-generate -> Mỹ MUST keep OFF on Wednesday (day 2) and Châu MUST NOT be OFF on Wednesday
    const autoRes = await fetch(`${baseUrl}/api/weeks/${targetWeek}/auto-generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetGroups: ['NV_VAN_PHONG'],
        generateNightShifts: false,
        autoUseNb: true
      })
    });
    assert.equal(autoRes.status, 200);
    const autoWeek = await autoRes.json();
    assert.equal(autoWeek.dayGrid[my.id]['2'].status, 'OFF');
    assert.notEqual(autoWeek.dayGrid[chau.id]['2'].status, 'OFF');
    const pairConflicts = autoWeek.evaluation.warnings.filter((w) => w.code === 'PAIR_SAME_DAY_OFF');
    assert.equal(pairConflicts.length, 0);
  });
});

test('Contract FR-027: Admin auth blocks anonymous access to schedule/admin APIs while keeping /xin-nghi public', async () => {
  const db = createDatabase(':memory:');
  seedDatabaseIfEmpty(db);
  const repository = new ScheduleRepository(db);
  const app = createApp({ repository, requireAdminAuth: true, adminPassword: 'secret-admin-pass' });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    // 1. Public employee endpoints work without token
    const empRes = await fetch(`${baseUrl}/api/employees`);
    assert.equal(empRes.status, 200);
    const { employees } = await empRes.json();

    const groupsRes = await fetch(`${baseUrl}/api/groups`);
    assert.equal(groupsRes.status, 200);

    const postLeaveRes = await fetch(`${baseUrl}/api/leave-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId: employees[0].id,
        requestDate: '2027-06-02',
        requestType: 'OFF',
        reason: 'Xin nghỉ việc cá nhân'
      })
    });
    assert.equal(postLeaveRes.status, 201);
    const { request: leaveReq } = await postLeaveRes.json();

    // 2. Admin schedule & approval endpoints reject anonymous requests with 401
    const unauthWeek = await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`);
    assert.equal(unauthWeek.status, 401);

    const unauthApprove = await fetch(`${baseUrl}/api/leave-requests/${leaveReq.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'APPROVED' })
    });
    assert.equal(unauthApprove.status, 401);

    // 3. Wrong password returns 401; correct password returns token and unlocks Admin APIs
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' })
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'secret-admin-pass' })
    });
    assert.equal(goodLogin.status, 200);
    const { token } = await goodLogin.json();
    assert.ok(token);

    const authWeek = await fetch(`${baseUrl}/api/weeks/${SAMPLE_WEEK_START}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(authWeek.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});

test('Contract FR-028: Multi-day cross-week leave, pre-check (NB block + exam/pair warnings), required reject reason, and APPROVED->CANCELLED refund', async () => {
  await withTestServer(async (baseUrl) => {
    const weekRes = await (await fetch(`${baseUrl}/api/weeks/2027-07-05`)).json();
    const my = weekRes.employees.find((e) => e.fullName === 'Mỹ');
    const chau = weekRes.employees.find((e) => e.fullName === 'Châu');
    assert.ok(my && chau);

    // 1. Live summary for Mỹ
    const sumRes = await (await fetch(`${baseUrl}/api/employees/${my.id}/leave-summary?year=2027`)).json();
    assert.equal(sumRes.summary.annualLeaveQuota, 13);
    assert.equal(sumRes.summary.nbBalance, 0);

    // 2. Pre-check NB when nbBalance = 0 -> blocked!
    const nbCheck = await (
      await fetch(`${baseUrl}/api/leave-requests/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: my.id,
          startDate: '2027-07-07',
          endDate: '2027-07-07',
          requestType: 'NB'
        })
      })
    ).json();
    assert.equal(nbCheck.ok, false);
    assert.ok(nbCheck.errors.some((e) => e.includes('Không đủ quỹ Nghỉ bù')));

    // 3. Multi-day cross-week LEAVE (Fri 2027-07-09 -> Mon 2027-07-12 = 4 days)
    const createRes = await fetch(`${baseUrl}/api/leave-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId: my.id,
        startDate: '2027-07-09',
        endDate: '2027-07-12',
        requestType: 'LEAVE',
        reason: 'Nghỉ phép gia đình 4 ngày'
      })
    });
    assert.equal(createRes.status, 201);
    const { request: multiReq } = await createRes.json();
    assert.equal(multiReq.totalDays, 4);

    // 4. Pair conflict pre-check for Châu on 2027-07-09 -> emits pair warning!
    const pairCheck = await (
      await fetch(`${baseUrl}/api/leave-requests/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: chau.id,
          startDate: '2027-07-09',
          endDate: '2027-07-09',
          requestType: 'OFF'
        })
      })
    ).json();
    assert.equal(pairCheck.pairConflicts.length, 1);

    // 5. Reject without reason -> 400 ValidationError
    const badReject = await fetch(`${baseUrl}/api/leave-requests/${multiReq.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'REJECTED', adminNote: '' })
    });
    assert.equal(badReject.status, 400);

    // 6. Approve multi-day request -> applies across both weeks (2027-07-05 & 2027-07-12) and deducts 4 leave days
    const approveRes = await fetch(`${baseUrl}/api/leave-requests/${multiReq.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'APPROVED' })
    });
    assert.equal(approveRes.status, 200);

    const w1 = await (await fetch(`${baseUrl}/api/weeks/2027-07-05`)).json();
    const w2 = await (await fetch(`${baseUrl}/api/weeks/2027-07-12`)).json();
    assert.equal(w1.dayGrid[my.id]['4'].status, 'LEAVE');
    assert.equal(w1.dayGrid[my.id]['5'].status, 'LEAVE');
    assert.equal(w1.dayGrid[my.id]['6'].status, 'LEAVE');
    assert.equal(w2.dayGrid[my.id]['0'].status, 'LEAVE');

    const sumAfterApprove = await (
      await fetch(`${baseUrl}/api/employees/${my.id}/leave-summary?year=2027`)
    ).json();
    assert.equal(sumAfterApprove.summary.annualLeaveUsed, 4);

    // 7. Revoke APPROVED request -> reverts all 4 LEAVE cells & refunds annualLeaveUsed back to 0!
    const revokeRes = await fetch(`${baseUrl}/api/leave-requests/${multiReq.id}/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: 'Nhân viên báo đi làm lại' })
    });
    assert.equal(revokeRes.status, 200);
    const { request: cancelledReq } = await revokeRes.json();
    assert.equal(cancelledReq.status, 'CANCELLED');

    const sumAfterRevoke = await (
      await fetch(`${baseUrl}/api/employees/${my.id}/leave-summary?year=2027`)
    ).json();
    assert.equal(sumAfterRevoke.summary.annualLeaveUsed, 0);

    // Both weeks restored to completely blank (auto-filled WORK cells also cleared)
    const w1After = await (await fetch(`${baseUrl}/api/weeks/2027-07-05`)).json();
    const w2After = await (await fetch(`${baseUrl}/api/weeks/2027-07-12`)).json();
    assert.equal(Object.keys(w1After.dayGrid[my.id] || {}).length, 0);
    assert.equal(Object.keys(w2After.dayGrid[my.id] || {}).length, 0);

    // 8. Logs recorded CREATED -> APPROVED -> CANCELLED
    const logsRes = await (await fetch(`${baseUrl}/api/leave-requests/${multiReq.id}/logs`)).json();
    assert.equal(logsRes.logs.length, 3);

    // 9. OFF request for the current week is blocked (must be submitted before Sunday of the preceding week)
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const sameWeekOff = await fetch(`${baseUrl}/api/leave-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId: my.id,
        startDate: todayIso,
        endDate: todayIso,
        requestType: 'OFF',
        reason: 'Xin nghỉ trong tuần hiện tại'
      })
    });
    assert.equal(sameWeekOff.status, 400);
  });
});
