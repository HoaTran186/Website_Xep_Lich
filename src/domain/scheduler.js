import crypto from 'node:crypto';
import {
  ValidationError,
  ConflictError,
  NotFoundError,
  InvalidStateError
} from './errors.js';
import {
  parseStrictIsoTimestamp,
  intervalsOverlap,
  normalizeAssignee,
  getDayBoundsMs,
  getWorkdayBoundsMs,
  formatTimestampWithOffset
} from './time.js';

function toPublicAppointment(record) {
  return {
    id: record.id,
    title: record.title,
    assignee: record.assignee,
    startTime: record.startTime,
    endTime: record.endTime,
    status: record.status,
    createdAt: record.createdAt,
    cancelledAt: record.cancelledAt
  };
}

export class AppointmentScheduler {
  constructor({ store = null } = {}) {
    this.store = store;
    this._seqCounter = 0;
    this._records = [];

    if (this.store) {
      const loaded = this.store.load();
      for (const item of loaded) {
        const start = parseStrictIsoTimestamp(item.startTime, 'startTime');
        const end = parseStrictIsoTimestamp(item.endTime, 'endTime');
        this._records.push({
          ...item,
          _assigneeKey: normalizeAssignee(item.assignee),
          _startMs: start.ms,
          _endMs: end.ms,
          _seq: ++this._seqCounter
        });
      }
    }
  }

  _persist() {
    if (this.store) {
      this.store.save(this._records.map(toPublicAppointment));
    }
  }

  createAppointment(input = {}) {
    const errors = [];

    const rawTitle = typeof input.title === 'string' ? input.title.trim() : '';
    if (rawTitle.length < 1 || rawTitle.length > 200) {
      errors.push('title must be a non-empty string between 1 and 200 characters');
    }

    const rawAssignee = typeof input.assignee === 'string' ? input.assignee.trim() : '';
    if (rawAssignee.length < 1 || rawAssignee.length > 100) {
      errors.push('assignee must be a non-empty string between 1 and 100 characters');
    }

    let start = null;
    let end = null;
    try {
      start = parseStrictIsoTimestamp(input.startTime, 'startTime');
    } catch (err) {
      errors.push(...(err.details || [err.message]));
    }
    try {
      end = parseStrictIsoTimestamp(input.endTime, 'endTime');
    } catch (err) {
      errors.push(...(err.details || [err.message]));
    }

    if (start && end && end.ms <= start.ms) {
      errors.push('endTime must be strictly after startTime');
    }

    if (errors.length > 0) {
      throw new ValidationError('Invalid appointment input', errors);
    }

    const assigneeKey = normalizeAssignee(rawAssignee);
    const conflicts = this._records
      .filter(
        (r) =>
          r.status === 'scheduled' &&
          r._assigneeKey === assigneeKey &&
          intervalsOverlap(start.ms, end.ms, r._startMs, r._endMs)
      )
      .sort((a, b) => a._startMs - b._startMs || a._endMs - b._endMs || a._seq - b._seq)
      .map(toPublicAppointment);

    if (conflicts.length > 0) {
      let suggestedSlot = null;
      const durationMinutes = Math.ceil((end.ms - start.ms) / 60_000);
      if (durationMinutes >= 1 && durationMinutes <= 1440) {
        try {
          suggestedSlot = this.findNextAvailableSlot({
            assignee: rawAssignee,
            date: start.localDate,
            durationMinutes,
            earliestStart: start.raw,
            timezoneOffset: start.offset
          });
        } catch {
          suggestedSlot = null;
        }
      }
      throw new ConflictError(
        `Appointment conflicts with existing schedule for ${rawAssignee}`,
        { conflicts, suggestedSlot }
      );
    }

    const record = {
      id: `apt-${crypto.randomUUID()}`,
      title: rawTitle,
      assignee: rawAssignee,
      startTime: start.raw,
      endTime: end.raw,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
      cancelledAt: null,
      _assigneeKey: assigneeKey,
      _startMs: start.ms,
      _endMs: end.ms,
      _seq: ++this._seqCounter
    };

    this._records.push(record);
    this._persist();
    return toPublicAppointment(record);
  }

  listAppointments({
    assignee,
    date,
    timezoneOffset = '+07:00',
    includeCancelled = false
  } = {}) {
    let assigneeKey = null;
    if (assignee !== undefined && assignee !== null && String(assignee).trim() !== '') {
      assigneeKey = normalizeAssignee(String(assignee));
    }

    let dayBounds = null;
    if (date !== undefined && date !== null && String(date).trim() !== '') {
      dayBounds = getDayBoundsMs(String(date).trim(), timezoneOffset);
    }

    return this._records
      .filter((r) => {
        if (!includeCancelled && r.status === 'cancelled') return false;
        if (assigneeKey && r._assigneeKey !== assigneeKey) return false;
        if (dayBounds && !intervalsOverlap(r._startMs, r._endMs, dayBounds.startMs, dayBounds.endMs)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a._startMs - b._startMs || a._endMs - b._endMs || a._seq - b._seq)
      .map(toPublicAppointment);
  }

  cancelAppointment(id) {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new ValidationError('Invalid appointment id', ['id must be a non-empty string']);
    }
    const target = this._records.find((r) => r.id === id);
    if (!target) {
      throw new NotFoundError(`Appointment '${id}' not found`, id);
    }
    if (target.status === 'cancelled') {
      throw new InvalidStateError(`Appointment '${id}' is already cancelled`, {
        appointmentId: id,
        currentStatus: 'cancelled'
      });
    }
    target.status = 'cancelled';
    target.cancelledAt = new Date().toISOString();
    this._persist();
    return toPublicAppointment(target);
  }

  findNextAvailableSlot({
    assignee,
    date,
    durationMinutes,
    earliestStart,
    workdayStart = '08:00',
    workdayEnd = '17:00',
    timezoneOffset = '+07:00'
  } = {}) {
    const errors = [];
    const rawAssignee = typeof assignee === 'string' ? assignee.trim() : '';
    if (rawAssignee.length === 0) {
      errors.push('assignee is required');
    }

    if (
      typeof durationMinutes !== 'number' ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1 ||
      durationMinutes > 1440
    ) {
      errors.push('durationMinutes must be an integer between 1 and 1440');
    }

    let workdayBounds = null;
    try {
      workdayBounds = getWorkdayBoundsMs(date, workdayStart, workdayEnd, timezoneOffset);
    } catch (err) {
      errors.push(...(err.details || [err.message]));
    }

    let earliestMs = null;
    if (earliestStart !== undefined && earliestStart !== null && String(earliestStart).trim() !== '') {
      try {
        earliestMs = parseStrictIsoTimestamp(String(earliestStart), 'earliestStart').ms;
      } catch (err) {
        errors.push(...(err.details || [err.message]));
      }
    }

    if (errors.length > 0) {
      throw new ValidationError('Invalid slot query', errors);
    }

    const durationMs = durationMinutes * 60_000;
    let cursor =
      earliestMs !== null ? Math.max(workdayBounds.startMs, earliestMs) : workdayBounds.startMs;

    if (cursor + durationMs > workdayBounds.endMs) {
      return null;
    }

    const assigneeKey = normalizeAssignee(rawAssignee);
    const active = this._records
      .filter(
        (r) =>
          r.status === 'scheduled' &&
          r._assigneeKey === assigneeKey &&
          intervalsOverlap(r._startMs, r._endMs, cursor, workdayBounds.endMs)
      )
      .sort((a, b) => a._startMs - b._startMs || a._endMs - b._endMs);

    for (const apt of active) {
      if (cursor + durationMs <= apt._startMs) {
        return {
          startTime: formatTimestampWithOffset(cursor, timezoneOffset),
          endTime: formatTimestampWithOffset(cursor + durationMs, timezoneOffset),
          durationMinutes
        };
      }
      if (apt._endMs > cursor) {
        cursor = apt._endMs;
      }
      if (cursor + durationMs > workdayBounds.endMs) {
        return null;
      }
    }

    if (cursor + durationMs <= workdayBounds.endMs) {
      return {
        startTime: formatTimestampWithOffset(cursor, timezoneOffset),
        endTime: formatTimestampWithOffset(cursor + durationMs, timezoneOffset),
        durationMinutes
      };
    }

    return null;
  }
}
