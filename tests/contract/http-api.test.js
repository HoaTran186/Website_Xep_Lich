import test from 'node:test';
import assert from 'node:assert/strict';
import { AppointmentScheduler } from '../../src/domain/scheduler.js';
import { createApp } from '../../src/server/app.js';

async function withServer(fn) {
  const scheduler = new AppointmentScheduler();
  const server = createApp({ scheduler });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Contract: GET /health returns 200 { status: "ok" }', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  });
});

test('Contract US1: POST /api/appointments returns 201, 400 on validation error, 409 on conflict', async () => {
  await withServer(async (baseUrl) => {
    const okRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Họp khách hàng A',
        assignee: 'Lan',
        startTime: '2026-12-15T09:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      })
    });
    assert.equal(okRes.status, 201);
    const created = await okRes.json();
    assert.equal(created.appointment.status, 'scheduled');

    // Validation error (400)
    const badRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Sai giờ',
        assignee: 'Lan',
        startTime: '2026-12-15T11:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      })
    });
    assert.equal(badRes.status, 400);
    const badBody = await badRes.json();
    assert.equal(badBody.error.code, 'VALIDATION_ERROR');

    // Conflict error (409) with conflicts & suggestedSlot
    const conflictRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Trùng giờ',
        assignee: 'Lan',
        startTime: '2026-12-15T09:30:00+07:00',
        endTime: '2026-12-15T10:30:00+07:00'
      })
    });
    assert.equal(conflictRes.status, 409);
    const conflictBody = await conflictRes.json();
    assert.equal(conflictBody.error.code, 'CONFLICT');
    assert.equal(conflictBody.error.conflicts.length, 1);
    assert.equal(conflictBody.error.suggestedSlot.startTime, '2026-12-15T10:00:00+07:00');
  });
});

test('Contract US2: GET /api/appointments supports filtering and validates date query', async () => {
  await withServer(async (baseUrl) => {
    for (const item of [
      {
        title: 'Chiều',
        assignee: 'Lan',
        startTime: '2026-12-15T14:00:00+07:00',
        endTime: '2026-12-15T15:00:00+07:00'
      },
      {
        title: 'Sáng',
        assignee: 'Lan',
        startTime: '2026-12-15T08:30:00+07:00',
        endTime: '2026-12-15T09:30:00+07:00'
      }
    ]) {
      await fetch(`${baseUrl}/api/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item)
      });
    }

    const listRes = await fetch(`${baseUrl}/api/appointments?assignee=Lan&date=2026-12-15`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.total, 2);
    assert.deepEqual(
      listBody.appointments.map((a) => a.title),
      ['Sáng', 'Chiều']
    );

    const invalidDateRes = await fetch(`${baseUrl}/api/appointments?date=2026-99-99`);
    assert.equal(invalidDateRes.status, 400);
    assert.equal((await invalidDateRes.json()).error.code, 'VALIDATION_ERROR');
  });
});

test('Contract US3: cancel endpoint (200/404/409) and next-available slot endpoint (200/400)', async () => {
  await withServer(async (baseUrl) => {
    const createRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Lịch mẫu',
        assignee: 'Lan',
        startTime: '2026-12-15T08:00:00+07:00',
        endTime: '2026-12-15T09:00:00+07:00'
      })
    });
    const { appointment } = await createRes.json();

    // Next slot should be 09:00-10:00
    const slotRes = await fetch(
      `${baseUrl}/api/slots/next-available?assignee=Lan&date=2026-12-15&durationMinutes=60`
    );
    assert.equal(slotRes.status, 200);
    const slotBody = await slotRes.json();
    assert.equal(slotBody.available, true);
    assert.equal(slotBody.slot.startTime, '2026-12-15T09:00:00+07:00');

    // Invalid durationMinutes -> 400
    const badSlotRes = await fetch(
      `${baseUrl}/api/slots/next-available?assignee=Lan&date=2026-12-15&durationMinutes=0`
    );
    assert.equal(badSlotRes.status, 400);

    // Cancel -> 200
    const cancelRes = await fetch(`${baseUrl}/api/appointments/${appointment.id}/cancel`, {
      method: 'POST'
    });
    assert.equal(cancelRes.status, 200);
    assert.equal((await cancelRes.json()).appointment.status, 'cancelled');

    // Duplicate cancel -> 409 INVALID_STATE
    const dupRes = await fetch(`${baseUrl}/api/appointments/${appointment.id}/cancel`, {
      method: 'POST'
    });
    assert.equal(dupRes.status, 409);
    assert.equal((await dupRes.json()).error.code, 'INVALID_STATE');

    // Unknown id -> 404 NOT_FOUND
    const missingRes = await fetch(`${baseUrl}/api/appointments/apt-unknown/cancel`, {
      method: 'POST'
    });
    assert.equal(missingRes.status, 404);
    assert.equal((await missingRes.json()).error.code, 'NOT_FOUND');
  });
});
