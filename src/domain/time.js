import { ValidationError } from './errors.js';

const ISO_TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK_RE = /^(\d{2}):(\d{2})$/;
const OFFSET_RE = /^(Z|([+-])(\d{2}):(\d{2}))$/;

function assertValidCalendarDate(year, month, day, fieldName) {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} contains an out-of-range calendar date`
    ]);
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} is not a real calendar date`
    ]);
  }
}

export function parseTimezoneOffset(offset, fieldName = 'timezoneOffset') {
  if (typeof offset !== 'string') {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} must be a string in Z or ±HH:MM format`
    ]);
  }
  const match = OFFSET_RE.exec(offset);
  if (!match) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} must be in Z or ±HH:MM format`
    ]);
  }
  if (match[1] === 'Z') {
    return { offset: 'Z', offsetMinutes: 0 };
  }
  const sign = match[2] === '-' ? -1 : 1;
  const hours = Number(match[3]);
  const minutes = Number(match[4]);
  if (hours > 23 || minutes > 59) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} offset hours/minutes out of range`
    ]);
  }
  return { offset, offsetMinutes: sign * (hours * 60 + minutes) };
}

export function parseCalendarDate(dateStr, fieldName = 'date') {
  if (typeof dateStr !== 'string') {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} must be a YYYY-MM-DD string`
    ]);
  }
  const match = DATE_RE.exec(dateStr);
  if (!match) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} must match YYYY-MM-DD`
    ]);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  assertValidCalendarDate(year, month, day, fieldName);
  return { year, month, day, raw: dateStr };
}

export function parseClockTime(clockStr, fieldName = 'time') {
  if (typeof clockStr !== 'string') {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} must be an HH:MM string`
    ]);
  }
  const match = CLOCK_RE.exec(clockStr);
  if (!match) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} must match HH:MM`
    ]);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} hours/minutes out of range`
    ]);
  }
  return { hours, minutes };
}

export function parseStrictIsoTimestamp(value, fieldName = 'timestamp') {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} is required and must be an ISO-8601 string with timezone`
    ]);
  }
  const match = ISO_TIMESTAMP_RE.exec(value);
  if (!match) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} must be a valid ISO-8601 timestamp with timezone (e.g. 2026-12-15T09:00:00+07:00)`
    ]);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  const seconds = Number(match[6]);
  const millis = match[7] ? Number(match[7].padEnd(3, '0')) : 0;
  const offsetStr = match[8];

  assertValidCalendarDate(year, month, day, fieldName);
  if (hours > 23 || minutes > 59 || seconds > 59) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      `${fieldName} contains an invalid time of day`
    ]);
  }
  const { offsetMinutes } = parseTimezoneOffset(offsetStr, fieldName);
  const utcMs =
    Date.UTC(year, month - 1, day, hours, minutes, seconds, millis) -
    offsetMinutes * 60_000;

  return {
    raw: value,
    ms: utcMs,
    offset: offsetStr,
    offsetMinutes,
    localDate: `${match[1]}-${match[2]}-${match[3]}`
  };
}

export function intervalsOverlap(aStartMs, aEndMs, bStartMs, bEndMs) {
  return aStartMs < bEndMs && bStartMs < aEndMs;
}

export function normalizeAssignee(assignee) {
  return assignee.trim().toLowerCase();
}

export function getDayBoundsMs(dateStr, timezoneOffset = '+07:00') {
  const { year, month, day } = parseCalendarDate(dateStr, 'date');
  const { offsetMinutes } = parseTimezoneOffset(timezoneOffset, 'timezoneOffset');
  const startMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0) - offsetMinutes * 60_000;
  const endMs = startMs + 24 * 60 * 60 * 1000;
  return { startMs, endMs };
}

export function getWorkdayBoundsMs(
  dateStr,
  workdayStart = '08:00',
  workdayEnd = '17:00',
  timezoneOffset = '+07:00'
) {
  const { year, month, day } = parseCalendarDate(dateStr, 'date');
  const startClock = parseClockTime(workdayStart, 'workdayStart');
  const endClock = parseClockTime(workdayEnd, 'workdayEnd');
  const { offsetMinutes } = parseTimezoneOffset(timezoneOffset, 'timezoneOffset');

  const startMs =
    Date.UTC(year, month - 1, day, startClock.hours, startClock.minutes, 0, 0) -
    offsetMinutes * 60_000;
  const endMs =
    Date.UTC(year, month - 1, day, endClock.hours, endClock.minutes, 0, 0) -
    offsetMinutes * 60_000;

  if (endMs <= startMs) {
    throw new ValidationError('Invalid workday bounds', [
      'workdayEnd must be strictly after workdayStart'
    ]);
  }
  return { startMs, endMs };
}

export function formatTimestampWithOffset(utcMs, offset = '+07:00') {
  const { offsetMinutes } = parseTimezoneOffset(offset, 'timezoneOffset');
  const shifted = new Date(utcMs + offsetMinutes * 60_000);
  const pad2 = (n) => String(n).padStart(2, '0');
  const yyyy = String(shifted.getUTCFullYear()).padStart(4, '0');
  const mm = pad2(shifted.getUTCMonth() + 1);
  const dd = pad2(shifted.getUTCDate());
  const hh = pad2(shifted.getUTCHours());
  const mi = pad2(shifted.getUTCMinutes());
  const ss = pad2(shifted.getUTCSeconds());
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}${offset}`;
}
