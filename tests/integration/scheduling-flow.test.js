import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { AppointmentScheduler } from '../../src/domain/scheduler.js';
import { JsonFileStore } from '../../src/storage/json-store.js';
import { createApp } from '../../src/server/app.js';

test('Integration E2E: full US1 -> US2 -> US3 journey over HTTP and static UI served at /', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xep-lich-test-'));
  const dataFile = path.join(tmpDir, 'appointments.json');
  const store = new JsonFileStore(dataFile);
  const scheduler = new AppointmentScheduler({ store });
  const server = createApp({ scheduler });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Static UI served
    const uiRes = await fetch(`${baseUrl}/`);
    assert.equal(uiRes.status, 200);
    const html = await uiRes.text();
    assert.ok(html.includes('Website Xếp Lịch'));

    // US1: Create 09:00-10:00 for Lan
    const r1 = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Họp khách hàng A',
        assignee: 'Lan',
        startTime: '2026-12-15T09:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      })
    });
    assert.equal(r1.status, 201);
    const { appointment: apt1 } = await r1.json();

    // US1: Conflict at 09:30-10:30 gives suggestedSlot 10:00-11:00
    const rConflict = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Họp khách hàng B',
        assignee: 'Lan',
        startTime: '2026-12-15T09:30:00+07:00',
        endTime: '2026-12-15T10:30:00+07:00'
      })
    });
    assert.equal(rConflict.status, 409);
    const conflictData = await rConflict.json();
    const suggested = conflictData.error.suggestedSlot;
    assert.equal(suggested.startTime, '2026-12-15T10:00:00+07:00');

    // US1: Accept suggested adjacent slot 10:00-11:00
    const r2 = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Họp khách hàng B',
        assignee: 'Lan',
        startTime: suggested.startTime,
        endTime: suggested.endTime
      })
    });
    assert.equal(r2.status, 201);

    // US2: List ordered appointments
    const rList = await fetch(`${baseUrl}/api/appointments?assignee=Lan&date=2026-12-15`);
    assert.equal(rList.status, 200);
    const listData = await rList.json();
    assert.equal(listData.total, 2);
    assert.deepEqual(
      listData.appointments.map((a) => a.title),
      ['Họp khách hàng A', 'Họp khách hàng B']
    );

    // US3: Cancel apt1 and re-book 09:00-10:00
    const rCancel = await fetch(`${baseUrl}/api/appointments/${apt1.id}/cancel`, {
      method: 'POST'
    });
    assert.equal(rCancel.status, 200);

    const rRebook = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Họp thay thế',
        assignee: 'Lan',
        startTime: '2026-12-15T09:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      })
    });
    assert.equal(rRebook.status, 201);

    // Verify JsonFileStore persisted across new AppointmentScheduler instance
    const reloaded = new AppointmentScheduler({ store: new JsonFileStore(dataFile) });
    const reloadedActive = reloaded.listAppointments({ assignee: 'Lan', date: '2026-12-15' });
    assert.deepEqual(
      reloadedActive.map((a) => a.title),
      ['Họp thay thế', 'Họp khách hàng B']
    );
    const reloadedAll = reloaded.listAppointments({
      assignee: 'Lan',
      date: '2026-12-15',
      includeCancelled: true
    });
    assert.equal(reloadedAll.length, 3);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SC-003 Performance: operations stay well under 1000ms with >= 500 appointments', () => {
  const scheduler = new AppointmentScheduler();

  // Seed 500 non-overlapping appointments across 20 assignees and 25 slots each
  const seedStart = performance.now();
  for (let i = 0; i < 500; i++) {
    const assignee = `User-${i % 20}`;
    const day = 1 + Math.floor((i / 20) % 25);
    const dd = String(day).padStart(2, '0');
    scheduler.createAppointment({
      title: `Appointment ${i}`,
      assignee,
      startTime: `2026-12-${dd}T09:00:00+07:00`,
      endTime: `2026-12-${dd}T10:00:00+07:00`
    });
  }
  const seedElapsed = performance.now() - seedStart;

  const listStart = performance.now();
  const listed = scheduler.listAppointments({ assignee: 'User-0' });
  const listElapsed = performance.now() - listStart;
  assert.equal(listed.length, 25);

  const slotStart = performance.now();
  const slot = scheduler.findNextAvailableSlot({
    assignee: 'User-0',
    date: '2026-12-01',
    durationMinutes: 60,
    earliestStart: '2026-12-01T09:00:00+07:00'
  });
  const slotElapsed = performance.now() - slotStart;
  assert.equal(slot.startTime, '2026-12-01T10:00:00+07:00');

  assert.ok(seedElapsed < 1000, `Expected seeding 500 appointments < 1000ms, got ${seedElapsed}ms`);
  assert.ok(listElapsed < 1000, `Expected list < 1000ms, got ${listElapsed}ms`);
  assert.ok(slotElapsed < 1000, `Expected next slot < 1000ms, got ${slotElapsed}ms`);
});
