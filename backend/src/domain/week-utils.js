import { ValidationError } from './errors.js';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const DAY_NAMES_VI = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'CN'
];

export const WEEKEND_DAY_INDICES = new Set([5, 6]);

export function parseIsoDate(dateStr, fieldName = 'weekStart') {
  if (typeof dateStr !== 'string') {
    throw new ValidationError(`Invalid ${fieldName}`, [`${fieldName} must be a YYYY-MM-DD string`]);
  }
  const match = ISO_DATE_RE.exec(dateStr.trim());
  if (!match) {
    throw new ValidationError(`Invalid ${fieldName}`, [`${fieldName} must match YYYY-MM-DD`]);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new ValidationError(`Invalid ${fieldName}`, [`${fieldName} is not a real calendar date`]);
  }
  return dt;
}

export function formatIsoDate(dateObj) {
  const yyyy = String(dateObj.getUTCFullYear()).padStart(4, '0');
  const mm = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Normalizes any valid YYYY-MM-DD date to the Monday of that ISO week.
 */
export function normalizeWeekStart(dateStr, fieldName = 'weekStart') {
  const dt = parseIsoDate(dateStr, fieldName);
  const utcDay = dt.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const offsetToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  dt.setUTCDate(dt.getUTCDate() + offsetToMonday);
  return formatIsoDate(dt);
}

export function addWeeks(weekStart, deltaWeeks) {
  const monday = parseIsoDate(normalizeWeekStart(weekStart));
  monday.setUTCDate(monday.getUTCDate() + deltaWeeks * 7);
  return formatIsoDate(monday);
}

export function addDays(isoDate, deltaDays) {
  const dt = parseIsoDate(isoDate, 'date');
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatIsoDate(dt);
}

export function getWeekDates(weekStart) {
  const monday = parseIsoDate(normalizeWeekStart(weekStart));
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getTime());
    d.setUTCDate(monday.getUTCDate() + i);
    dates.push(formatIsoDate(d));
  }
  return dates;
}

export function formatShortDate(isoDate) {
  const dt = parseIsoDate(isoDate, 'date');
  return `${dt.getUTCDate()}/${dt.getUTCMonth() + 1}`;
}

export function validateDayIndex(dayIndex) {
  if (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex > 6) {
    throw new ValidationError('Invalid dayIndex', ['dayIndex must be an integer between 0 and 6']);
  }
  return dayIndex;
}

const COLLEGE_EXAM_LABEL_RE =
  /(?:^|[\s/(-])sh\s*c[đd](?:$|[\s/)-])|cao\s*[đd][ẳa]ng|sát\s*hạch\s*c[đd]/i;
const KTM_LABEL_RE = /(?:^|[\s/(-])ktm(?:$|[\s/)-])|ki[ểe]m\s*tra\s*m[ôo]n/i;
const FULL_EXAM_LABEL_RE = /(?:^|[\s/(-])sh(?:$|[\s/)-])|sát\s*hạch|sat\s*hach/i;

export const VALID_EXAM_TYPES = new Set(['FULL', 'COLLEGE', 'KTM']);

/**
 * Classifies a day sub-label into:
 * - 'COLLEGE': Sát hạch Cao Đẳng (SH CĐ) -> Nhóm 2 sân + Nghĩa + CNTT + Cantin Mỹ/Uyên + Diệp/Thúy (+ ngày trước)
 * - 'KTM': Kiểm tra môn (KTM) -> Nhóm 1 + Nhóm 2 + Nhóm 3 + Diệp/Thúy (+ ngày trước)
 * - 'FULL': Sát hạch (SH ST / Sát hạch) -> Nhóm 1 + Nhóm 2 + Nhóm 3 + Diệp/Thúy (+ ngày trước); các nhân sự khác của Nhóm 4 (NV_HO_TRO / Vincom) không bắt buộc
 * - null: Normal day
 */
export function getDayExamType(label) {
  if (typeof label !== 'string') return null;
  const trimmed = label.trim();
  if (!trimmed) return null;
  if (COLLEGE_EXAM_LABEL_RE.test(trimmed)) return 'COLLEGE';
  if (KTM_LABEL_RE.test(trimmed)) return 'KTM';
  if (FULL_EXAM_LABEL_RE.test(trimmed)) return 'FULL';
  return null;
}

export function isExamDayLabel(label) {
  return getDayExamType(label) !== null;
}

export function getExamDayTypesFromLabels(dayLabels = {}) {
  const map = {};
  for (let d = 0; d < 7; d++) {
    const type = getDayExamType(dayLabels?.[String(d)] || dayLabels?.[d]);
    if (type) {
      map[String(d)] = type;
    }
  }
  return map;
}

export function getExamDaysFromLabels(dayLabels = {}) {
  return Object.keys(getExamDayTypesFromLabels(dayLabels))
    .map(Number)
    .sort((a, b) => a - b);
}

/**
 * Returns true if the employee MUST work full on Sát hạch Cao Đẳng (SH CĐ):
 * - All Group 2 (GV_SAN - GV trong sân)
 * - Explicitly flagged support personnel (CNTT: Thanh Sơn, Hữu Hòa, Trọng Duy, Trúc; Cantin: Mỹ, Uyên)
 */
export function isRequiredForCollegeExam(emp) {
  return Boolean(emp && (emp.departmentGroup === 'GV_SAN' || emp.requiredOnCollegeExam));
}

/**
 * Returns true if the employee MUST work full on KTM days:
 * - All Group 1 (GV_DAT - GV chạy DAT)
 * - All Group 2 (GV_SAN - GV trong sân)
 * - All Group 3 (NV_VAN_PHONG - NV văn phòng)
 */
export function isRequiredForKtm(emp) {
  return Boolean(
    emp &&
      (emp.departmentGroup === 'GV_DAT' ||
        emp.departmentGroup === 'GV_SAN' ||
        emp.departmentGroup === 'NV_VAN_PHONG')
  );
}

/**
 * Returns true for Diệp/Thúy (event-prep staff who works on every KTM / Sát hạch day
 * AND the day immediately preceding it).
 */
export function isEventPrepStaff(emp) {
  if (!emp) return false;
  const name = String(emp.fullName || '');
  return /di[ệe]p/i.test(name) && /th[úu]y/i.test(name);
}

/**
 * Returns true if the employee MUST work full on Sát hạch (SH ST / FULL) days:
 * - All Group 1 (GV_DAT), Group 2 (GV_SAN), Group 3 (NV_VAN_PHONG)
 * - In Group 4 (NV_HO_TRO / Nhóm Vincom): ONLY Diệp/Thúy is required; other members are exempt
 */
export function isRequiredForFullExam(emp) {
  if (!emp) return false;
  if (emp.departmentGroup === 'NV_HO_TRO') {
    return isEventPrepStaff(emp);
  }
  return true;
}

/**
 * Single source of truth for whether an employee is required to work on `dayIndex`
 * given `examDayTypes` ({ "0".."6": "FULL" | "COLLEGE" | "KTM" }).
 * Returns null if not required, or { reasonType: 'FULL'|'COLLEGE'|'KTM'|'PREP', targetEventType, eventDayIndex }.
 */
export function getEmployeeEventRequirementOnDay(emp, dayIndex, examDayTypes = {}) {
  if (!emp || !emp.canWorkDay) return null;

  const todayType = examDayTypes?.[String(dayIndex)] || null;
  if (todayType === 'FULL' && isRequiredForFullExam(emp)) {
    return { reasonType: 'FULL', targetEventType: 'FULL', eventDayIndex: dayIndex };
  }
  if (todayType === 'COLLEGE' && (isRequiredForCollegeExam(emp) || isEventPrepStaff(emp))) {
    return { reasonType: 'COLLEGE', targetEventType: 'COLLEGE', eventDayIndex: dayIndex };
  }
  if (todayType === 'KTM' && (isRequiredForKtm(emp) || isEventPrepStaff(emp))) {
    return { reasonType: 'KTM', targetEventType: 'KTM', eventDayIndex: dayIndex };
  }

  // Diệp/Thúy MUST also work the day immediately BEFORE any KTM / Sát hạch / SH CĐ day
  if (isEventPrepStaff(emp) && dayIndex < 6) {
    const tomorrowType = examDayTypes?.[String(dayIndex + 1)] || null;
    if (tomorrowType && VALID_EXAM_TYPES.has(tomorrowType)) {
      return {
        reasonType: 'PREP',
        targetEventType: tomorrowType,
        eventDayIndex: dayIndex + 1
      };
    }
  }

  return null;
}
