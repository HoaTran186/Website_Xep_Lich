import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseStrictIsoTimestamp,
  intervalsOverlap,
  normalizeAssignee,
  parseCalendarDate,
  getDayBoundsMs,
  getWorkdayBoundsMs,
  formatTimestampWithOffset
} from '../../src/domain/time.js';
import { ValidationError } from '../../src/domain/errors.js';

test('parseStrictIsoTimestamp accepts ISO-8601 with explicit timezone offset or Z', () => {
  const vn = parseStrictIsoTimestamp('2026-12-15T09:00:00+07:00', 'startTime');
  const utc = parseStrictIsoTimestamp('2026-12-15T02:00:00Z', 'startTime');
  assert.equal(vn.ms, utc.ms);
  assert.equal(vn.offset, '+07:00');
  assert.equal(utc.offset, 'Z');
});

test('parseStrictIsoTimestamp rejects missing timezone and non-existent calendar dates', () => {
  assert.throws(
    () => parseStrictIsoTimestamp('2026-12-15T09:00:00', 'startTime'),
    ValidationError
  );
  assert.throws(
    () => parseStrictIsoTimestamp('2026-02-30T09:00:00+07:00', 'startTime'),
    ValidationError
  );
  assert.throws(
    () => parseStrictIsoTimestamp('not-a-date', 'startTime'),
    ValidationError
  );
  assert.throws(
    () => parseStrictIsoTimestamp('2026-12-15T25:00:00+07:00', 'startTime'),
    ValidationError
  );
});

test('intervalsOverlap follows half-open [start, end) semantics', () => {
  const t08 = Date.parse('2026-12-15T08:00:00+07:00');
  const t09 = Date.parse('2026-12-15T09:00:00+07:00');
  const t0930 = Date.parse('2026-12-15T09:30:00+07:00');
  const t10 = Date.parse('2026-12-15T10:00:00+07:00');
  const t11 = Date.parse('2026-12-15T11:00:00+07:00');
  const t12 = Date.parse('2026-12-15T12:00:00+07:00');

  // Partial overlap
  assert.equal(intervalsOverlap(t09, t10, t0930, t11), true);
  // Encompassing overlap
  assert.equal(intervalsOverlap(t08, t12, t09, t10), true);
  // Identical interval
  assert.equal(intervalsOverlap(t09, t10, t09, t10), true);
  // Adjacent intervals (boundary touching) MUST NOT overlap
  assert.equal(intervalsOverlap(t09, t10, t10, t11), false);
  assert.equal(intervalsOverlap(t10, t11, t09, t10), false);
});

test('normalizeAssignee trims whitespace and lowercases', () => {
  assert.equal(normalizeAssignee('  Lan  '), 'lan');
  assert.equal(normalizeAssignee('MINH'), 'minh');
});

test('parseCalendarDate and workday bounds validate and format accurately', () => {
  assert.throws(() => parseCalendarDate('2026-02-29'), ValidationError);
  assert.throws(() => parseCalendarDate('15-12-2026'), ValidationError);

  const day = getDayBoundsMs('2026-12-15', '+07:00');
  assert.equal(day.endMs - day.startMs, 24 * 60 * 60 * 1000);

  const work = getWorkdayBoundsMs('2026-12-15', '08:00', '17:00', '+07:00');
  assert.equal(formatTimestampWithOffset(work.startMs, '+07:00'), '2026-12-15T08:00:00+07:00');
  assert.equal(formatTimestampWithOffset(work.endMs, '+07:00'), '2026-12-15T17:00:00+07:00');

  assert.throws(
    () => getWorkdayBoundsMs('2026-12-15', '17:00', '08:00', '+07:00'),
    ValidationError
  );
});
