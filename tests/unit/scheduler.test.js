import test from 'node:test';
import assert from 'node:assert/strict';
import { AppointmentScheduler } from '../../src/domain/scheduler.js';
import {
  ValidationError,
  ConflictError,
  NotFoundError,
  InvalidStateError
} from '../../src/domain/errors.js';

// === User Story 1: Create Appointment & Automatic Conflict Detection ===

test('US1: creates valid appointment with scheduled status and unique id', () => {
  const scheduler = new AppointmentScheduler();
  const apt = scheduler.createAppointment({
    title: '  Họp khách hàng A  ',
    assignee: '  Lan ',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });

  assert.ok(apt.id.startsWith('apt-'));
  assert.equal(apt.title, 'Họp khách hàng A');
  assert.equal(apt.assignee, 'Lan');
  assert.equal(apt.status, 'scheduled');
  assert.equal(apt.cancelledAt, null);
  assert.ok(apt.createdAt.endsWith('Z'));
});

test('US1: rejects overlapping appointment for same assignee (case-insensitive) with conflicts and suggestion', () => {
  const scheduler = new AppointmentScheduler();
  const first = scheduler.createAppointment({
    title: 'Họp khách hàng A',
    assignee: 'Lan',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });

  assert.throws(
    () =>
      scheduler.createAppointment({
        title: 'Họp nội bộ',
        assignee: ' lan ',
        startTime: '2026-12-15T09:30:00+07:00',
        endTime: '2026-12-15T10:30:00+07:00'
      }),
    (err) => {
      assert.ok(err instanceof ConflictError);
      assert.equal(err.code, 'CONFLICT');
      assert.equal(err.conflicts.length, 1);
      assert.equal(err.conflicts[0].id, first.id);
      assert.deepEqual(err.suggestedSlot, {
        startTime: '2026-12-15T10:00:00+07:00',
        endTime: '2026-12-15T11:00:00+07:00',
        durationMinutes: 60
      });
      return true;
    }
  );
});

test('US1: rejects encompassing overlap', () => {
  const scheduler = new AppointmentScheduler();
  scheduler.createAppointment({
    title: 'Slot giữa',
    assignee: 'Lan',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });

  assert.throws(
    () =>
      scheduler.createAppointment({
        title: 'Bao trùm',
        assignee: 'Lan',
        startTime: '2026-12-15T08:00:00+07:00',
        endTime: '2026-12-15T12:00:00+07:00'
      }),
    ConflictError
  );
});

test('US1: allows adjacent appointments for same assignee and overlapping for different assignees', () => {
  const scheduler = new AppointmentScheduler();
  const a1 = scheduler.createAppointment({
    title: 'Ca 1',
    assignee: 'Lan',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });
  const a2 = scheduler.createAppointment({
    title: 'Ca 2 nối tiếp',
    assignee: 'Lan',
    startTime: '2026-12-15T10:00:00+07:00',
    endTime: '2026-12-15T11:00:00+07:00'
  });
  const a3 = scheduler.createAppointment({
    title: 'Ca Minh trùng giờ Lan',
    assignee: 'Minh',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });

  assert.notEqual(a1.id, a2.id);
  assert.notEqual(a2.id, a3.id);
});

test('US1: validates title, assignee, length bounds, timestamps, and endTime > startTime', () => {
  const scheduler = new AppointmentScheduler();

  // endTime == startTime
  assert.throws(
    () =>
      scheduler.createAppointment({
        title: 'Zero duration',
        assignee: 'Lan',
        startTime: '2026-12-15T10:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      }),
    ValidationError
  );

  // endTime < startTime
  assert.throws(
    () =>
      scheduler.createAppointment({
        title: 'Reverse',
        assignee: 'Lan',
        startTime: '2026-12-15T11:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      }),
    ValidationError
  );

  // Blank title / assignee
  assert.throws(
    () =>
      scheduler.createAppointment({
        title: '   ',
        assignee: 'Lan',
        startTime: '2026-12-15T09:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      }),
    ValidationError
  );
  assert.throws(
    () =>
      scheduler.createAppointment({
        title: 'Valid',
        assignee: '   ',
        startTime: '2026-12-15T09:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      }),
    ValidationError
  );

  // Exceeds max lengths (title > 200, assignee > 100)
  assert.throws(
    () =>
      scheduler.createAppointment({
        title: 'x'.repeat(201),
        assignee: 'Lan',
        startTime: '2026-12-15T09:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      }),
    ValidationError
  );
  assert.throws(
    () =>
      scheduler.createAppointment({
        title: 'Valid',
        assignee: 'a'.repeat(101),
        startTime: '2026-12-15T09:00:00+07:00',
        endTime: '2026-12-15T10:00:00+07:00'
      }),
    ValidationError
  );
});

// === User Story 2: List Appointments by Assignee & Date ===

test('US2: lists appointments sorted chronologically ascending with assignee, date, and cancelled filters', () => {
  const scheduler = new AppointmentScheduler();
  scheduler.createAppointment({
    title: 'Chiều',
    assignee: 'Lan',
    startTime: '2026-12-15T14:00:00+07:00',
    endTime: '2026-12-15T15:00:00+07:00'
  });
  const cancelled = scheduler.createAppointment({
    title: 'Sáng sớm',
    assignee: 'Lan',
    startTime: '2026-12-15T08:30:00+07:00',
    endTime: '2026-12-15T09:30:00+07:00'
  });
  scheduler.createAppointment({
    title: 'Giữa sáng',
    assignee: 'Lan',
    startTime: '2026-12-15T10:00:00+07:00',
    endTime: '2026-12-15T11:00:00+07:00'
  });
  scheduler.createAppointment({
    title: 'Ngày khác',
    assignee: 'Lan',
    startTime: '2026-12-16T09:00:00+07:00',
    endTime: '2026-12-16T10:00:00+07:00'
  });
  scheduler.createAppointment({
    title: 'Người khác',
    assignee: 'Minh',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });

  const allLanDay15 = scheduler.listAppointments({ assignee: 'lan', date: '2026-12-15' });
  assert.deepEqual(
    allLanDay15.map((a) => a.title),
    ['Sáng sớm', 'Giữa sáng', 'Chiều']
  );

  // Cancel one and verify includeCancelled defaults to false
  scheduler.cancelAppointment(cancelled.id);
  const activeOnly = scheduler.listAppointments({ assignee: 'Lan', date: '2026-12-15' });
  assert.deepEqual(
    activeOnly.map((a) => a.title),
    ['Giữa sáng', 'Chiều']
  );

  const withCancelled = scheduler.listAppointments({
    assignee: 'Lan',
    date: '2026-12-15',
    includeCancelled: true
  });
  assert.deepEqual(
    withCancelled.map((a) => a.title),
    ['Sáng sớm', 'Giữa sáng', 'Chiều']
  );
});

// === User Story 3: Cancel Appointment & Suggest Next Available Slot ===

test('US3: cancelling frees the time slot and rejects duplicate or unknown cancellations', () => {
  const scheduler = new AppointmentScheduler();
  const apt = scheduler.createAppointment({
    title: 'Ca sáng',
    assignee: 'Lan',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });

  const cancelled = scheduler.cancelAppointment(apt.id);
  assert.equal(cancelled.status, 'cancelled');
  assert.ok(cancelled.cancelledAt);

  // Re-booking freed slot succeeds
  const rebooked = scheduler.createAppointment({
    title: 'Ca sáng mới',
    assignee: 'Lan',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });
  assert.equal(rebooked.status, 'scheduled');

  // Double cancel -> InvalidStateError
  assert.throws(() => scheduler.cancelAppointment(apt.id), InvalidStateError);

  // Non-existent id -> NotFoundError
  assert.throws(() => scheduler.cancelAppointment('apt-does-not-exist'), NotFoundError);
});

test('US3: findNextAvailableSlot skips gaps that are too short and returns null when full', () => {
  const scheduler = new AppointmentScheduler();
  scheduler.createAppointment({
    title: 'Lịch 1',
    assignee: 'Lan',
    startTime: '2026-12-15T09:00:00+07:00',
    endTime: '2026-12-15T10:00:00+07:00'
  });
  scheduler.createAppointment({
    title: 'Lịch 2',
    assignee: 'Lan',
    startTime: '2026-12-15T10:15:00+07:00',
    endTime: '2026-12-15T11:30:00+07:00'
  });

  // Gap 10:00-10:15 is only 15m -> must skip to 11:30-12:30
  const slot = scheduler.findNextAvailableSlot({
    assignee: 'Lan',
    date: '2026-12-15',
    durationMinutes: 60,
    earliestStart: '2026-12-15T09:00:00+07:00'
  });
  assert.deepEqual(slot, {
    startTime: '2026-12-15T11:30:00+07:00',
    endTime: '2026-12-15T12:30:00+07:00',
    durationMinutes: 60
  });

  // Fill entire workday for Minh -> no 60-min slot left
  scheduler.createAppointment({
    title: 'Full day',
    assignee: 'Minh',
    startTime: '2026-12-15T08:00:00+07:00',
    endTime: '2026-12-15T16:30:00+07:00'
  });
  const none = scheduler.findNextAvailableSlot({
    assignee: 'Minh',
    date: '2026-12-15',
    durationMinutes: 60
  });
  assert.equal(none, null);

  // Invalid durationMinutes
  assert.throws(
    () =>
      scheduler.findNextAvailableSlot({
        assignee: 'Lan',
        date: '2026-12-15',
        durationMinutes: 0
      }),
    ValidationError
  );
  assert.throws(
    () =>
      scheduler.findNextAvailableSlot({
        assignee: 'Lan',
        date: '2026-12-15',
        durationMinutes: -30
      }),
    ValidationError
  );
});
