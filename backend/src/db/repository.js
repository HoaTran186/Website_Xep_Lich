import { ValidationError, NotFoundError, ConflictError } from '../domain/errors.js';
import {
  normalizeWeekStart,
  addWeeks,
  addDays,
  getWeekDates,
  validateDayIndex,
  VALID_EXAM_TYPES,
  getDayExamType,
  isExamDayLabel,
  getExamDayTypesFromLabels,
  getExamDaysFromLabels,
  getEmployeeEventRequirementOnDay
} from '../domain/week-utils.js';
import { evaluateWeek } from '../domain/evaluator.js';
import { generateWeeklySchedule } from '../domain/auto-scheduler.js';
import { DEPARTMENT_GROUPS, VALID_DEPARTMENT_GROUPS } from './seed-data.js';

const GROUP_ALLOWS_DAT = new Map(DEPARTMENT_GROUPS.map((g) => [g.code, g.allowsDat]));

const VALID_DAY_STATUSES = new Set(['WORK', 'DAT', 'OFF', 'NB', 'LEAVE']);
const VALID_NIGHT_STATUSES = new Set(['NIGHT', 'NONE']);

function mapEmployeeRow(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    shortName: row.short_name,
    displayOrder: Number(row.display_order),
    departmentGroup: row.department_group || 'NV_VAN_PHONG',
    canWorkDay: Boolean(row.can_work_day),
    canWorkNight: Boolean(row.can_work_night),
    canDoDat: Boolean(row.can_do_dat),
    targetDayShifts: Number(row.target_day_shifts),
    initialNbBalance: Number(row.initial_nb_balance),
    annualLeaveQuota: Number(row.annual_leave_quota ?? 13),
    initialLeaveUsed: Number(row.initial_leave_used ?? 0),
    requiredOnCollegeExam:
      row.department_group === 'GV_SAN' || Boolean(row.required_on_college_exam),
    defaultFullNight: Boolean(row.default_full_night),
    fixedOffDay:
      row.fixed_off_day === null || row.fixed_off_day === undefined
        ? null
        : Number(row.fixed_off_day),
    active: Boolean(row.active),
    createdAt: row.created_at
  };
}

function parseDayLabels(jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export class ScheduleRepository {
  constructor(db) {
    this.db = db;
  }

  listGroups() {
    const rows = this.db
      .prepare('SELECT * FROM department_groups ORDER BY display_order ASC, code ASC')
      .all();
    if (rows.length === 0) {
      return DEPARTMENT_GROUPS.map((g) => ({ ...g }));
    }
    return rows.map((r) => ({
      code: r.code,
      label: r.label,
      shortLabel: r.short_label,
      description: r.description || '',
      allowsDat: Boolean(r.allows_dat),
      order: Number(r.display_order),
      updatedAt: r.updated_at
    }));
  }

  updateGroup(code, input = {}) {
    if (!VALID_DEPARTMENT_GROUPS.has(code)) {
      throw new NotFoundError(`Department group '${code}' not found`);
    }
    const existing = this.db
      .prepare('SELECT * FROM department_groups WHERE code = ?')
      .get(code);
    if (!existing) {
      throw new NotFoundError(`Department group '${code}' not found`);
    }

    const errors = [];
    const hasLabel = input.label !== undefined;
    const hasShortLabel = input.shortLabel !== undefined;

    const label = hasLabel
      ? typeof input.label === 'string'
        ? input.label.trim()
        : ''
      : existing.label;
    if (label.length < 1 || label.length > 100) {
      errors.push('Tên nhóm phải dài từ 1 đến 100 ký tự');
    }

    let shortLabel;
    if (hasShortLabel) {
      const rawShort = typeof input.shortLabel === 'string' ? input.shortLabel.trim() : '';
      shortLabel = rawShort || label.slice(0, 60);
    } else if (hasLabel) {
      shortLabel = label.slice(0, 60);
    } else {
      shortLabel = existing.short_label;
    }
    if (shortLabel.length < 1 || shortLabel.length > 60) {
      errors.push('Tên ngắn hiển thị của nhóm phải dài từ 1 đến 60 ký tự');
    }

    const description =
      input.description !== undefined
        ? typeof input.description === 'string'
          ? input.description.trim().slice(0, 240)
          : ''
        : existing.description || '';

    if (errors.length > 0) {
      throw new ValidationError('Invalid group input', errors);
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE department_groups
         SET label = ?, short_label = ?, description = ?, updated_at = ?
         WHERE code = ?`
      )
      .run(label, shortLabel, description, now, code);

    return this.listGroups().find((g) => g.code === code);
  }

  listEmployees({ includeInactive = false } = {}) {
    const sql = includeInactive
      ? 'SELECT * FROM employees ORDER BY display_order ASC, id ASC'
      : 'SELECT * FROM employees WHERE active = 1 ORDER BY display_order ASC, id ASC';
    return this.db.prepare(sql).all().map(mapEmployeeRow);
  }

  getEmployeeById(id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      throw new ValidationError('Invalid employee id', ['id must be a positive integer']);
    }
    const row = this.db.prepare('SELECT * FROM employees WHERE id = ?').get(numId);
    if (!row) {
      throw new NotFoundError(`Employee #${numId} not found`);
    }
    return mapEmployeeRow(row);
  }

  createEmployee(input = {}) {
    const errors = [];
    const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : '';
    if (fullName.length < 1 || fullName.length > 100) {
      errors.push('fullName must be a non-empty string (1–100 characters)');
    }

    const shortNameRaw =
      typeof input.shortName === 'string' && input.shortName.trim().length > 0
        ? input.shortName.trim()
        : fullName;
    if (shortNameRaw.length < 1 || shortNameRaw.length > 40) {
      errors.push('shortName must be 1–40 characters');
    }

    const targetDayShifts =
      input.targetDayShifts === undefined ? 6 : Number(input.targetDayShifts);
    if (!Number.isInteger(targetDayShifts) || targetDayShifts < 0 || targetDayShifts > 7) {
      errors.push('targetDayShifts must be an integer between 0 and 7');
    }

    const initialNbBalance =
      input.initialNbBalance === undefined ? 0 : Number(input.initialNbBalance);
    if (!Number.isInteger(initialNbBalance) || initialNbBalance < -30 || initialNbBalance > 60) {
      errors.push('initialNbBalance must be an integer between -30 and 60');
    }

    const annualLeaveQuota =
      input.annualLeaveQuota === undefined ? 13 : Number(input.annualLeaveQuota);
    if (!Number.isInteger(annualLeaveQuota) || annualLeaveQuota < 0 || annualLeaveQuota > 60) {
      errors.push('annualLeaveQuota must be an integer between 0 and 60');
    }

    const initialLeaveUsed =
      input.initialLeaveUsed === undefined ? 0 : Number(input.initialLeaveUsed);
    if (!Number.isInteger(initialLeaveUsed) || initialLeaveUsed < 0 || initialLeaveUsed > 60) {
      errors.push('initialLeaveUsed must be an integer between 0 and 60');
    }

    const departmentGroup =
      input.departmentGroup || (input.canDoDat ? 'GV_DAT' : 'NV_VAN_PHONG');
    if (!VALID_DEPARTMENT_GROUPS.has(departmentGroup)) {
      errors.push('departmentGroup must be one of GV_DAT, GV_SAN, NV_VAN_PHONG, NV_HO_TRO');
    }

    let fixedOffDay = null;
    if (input.fixedOffDay !== undefined && input.fixedOffDay !== null && input.fixedOffDay !== '') {
      fixedOffDay = Number(input.fixedOffDay);
      if (!Number.isInteger(fixedOffDay) || fixedOffDay < 0 || fixedOffDay > 6) {
        errors.push('fixedOffDay must be null or an integer between 0 and 6');
      }
    }

    let displayOrder;
    if (input.displayOrder !== undefined && input.displayOrder !== null && input.displayOrder !== '') {
      displayOrder = Number(input.displayOrder);
      if (!Number.isInteger(displayOrder) || displayOrder < 0) {
        errors.push('displayOrder must be a non-negative integer');
      }
    } else {
      const maxRow = this.db.prepare('SELECT COALESCE(MAX(display_order), 0) AS max_ord FROM employees').get();
      displayOrder = Number(maxRow.max_ord) + 1;
    }

    if (errors.length > 0) {
      throw new ValidationError('Invalid employee input', errors);
    }

    const canWorkDay = input.canWorkDay === undefined ? 1 : input.canWorkDay ? 1 : 0;
    const defaultFullNight = input.defaultFullNight ? 1 : 0;
    const canWorkNight = defaultFullNight || input.canWorkNight ? 1 : 0;
    const groupAllowsDat = GROUP_ALLOWS_DAT.get(departmentGroup) ?? false;
    const canDoDat = groupAllowsDat ? (input.canDoDat === undefined ? 1 : input.canDoDat ? 1 : 0) : 0;
    const requiredOnCollegeExam =
      departmentGroup === 'GV_SAN' ? 1 : input.requiredOnCollegeExam ? 1 : 0;
    const now = new Date().toISOString();

    const res = this.db
      .prepare(
        `INSERT INTO employees
         (full_name, short_name, display_order, department_group, can_work_day, can_work_night, can_do_dat, target_day_shifts, initial_nb_balance, annual_leave_quota, initial_leave_used, required_on_college_exam, default_full_night, fixed_off_day, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        fullName,
        shortNameRaw,
        displayOrder,
        departmentGroup,
        canWorkDay,
        canWorkNight,
        canDoDat,
        targetDayShifts,
        initialNbBalance,
        annualLeaveQuota,
        initialLeaveUsed,
        requiredOnCollegeExam,
        defaultFullNight,
        fixedOffDay,
        now
      );

    return this.getEmployeeById(Number(res.lastInsertRowid));
  }

  updateEmployee(id, input = {}) {
    const existing = this.getEmployeeById(id);
    const errors = [];

    const fullName =
      input.fullName !== undefined
        ? typeof input.fullName === 'string'
          ? input.fullName.trim()
          : ''
        : existing.fullName;
    if (fullName.length < 1 || fullName.length > 100) {
      errors.push('fullName must be a non-empty string (1–100 characters)');
    }

    let shortName =
      input.shortName !== undefined
        ? typeof input.shortName === 'string'
          ? input.shortName.trim()
          : ''
        : existing.shortName;
    if (
      fullName !== existing.fullName &&
      shortName === existing.shortName &&
      existing.shortName === existing.fullName
    ) {
      shortName = fullName;
    }
    if (shortName.length < 1 || shortName.length > 40) {
      errors.push('shortName must be a non-empty string (1–40 characters)');
    }

    const displayOrder =
      input.displayOrder !== undefined ? Number(input.displayOrder) : existing.displayOrder;
    if (!Number.isInteger(displayOrder) || displayOrder < 0) {
      errors.push('displayOrder must be a non-negative integer');
    }

    const targetDayShifts =
      input.targetDayShifts !== undefined
        ? Number(input.targetDayShifts)
        : existing.targetDayShifts;
    if (!Number.isInteger(targetDayShifts) || targetDayShifts < 0 || targetDayShifts > 7) {
      errors.push('targetDayShifts must be an integer between 0 and 7');
    }

    const initialNbBalance =
      input.initialNbBalance !== undefined
        ? Number(input.initialNbBalance)
        : existing.initialNbBalance;
    if (!Number.isInteger(initialNbBalance) || initialNbBalance < -30 || initialNbBalance > 60) {
      errors.push('initialNbBalance must be an integer between -30 and 60');
    }

    const annualLeaveQuota =
      input.annualLeaveQuota !== undefined
        ? Number(input.annualLeaveQuota)
        : existing.annualLeaveQuota;
    if (!Number.isInteger(annualLeaveQuota) || annualLeaveQuota < 0 || annualLeaveQuota > 60) {
      errors.push('annualLeaveQuota must be an integer between 0 and 60');
    }

    const initialLeaveUsed =
      input.initialLeaveUsed !== undefined
        ? Number(input.initialLeaveUsed)
        : existing.initialLeaveUsed;
    if (!Number.isInteger(initialLeaveUsed) || initialLeaveUsed < 0 || initialLeaveUsed > 60) {
      errors.push('initialLeaveUsed must be an integer between 0 and 60');
    }

    const departmentGroup =
      input.departmentGroup !== undefined ? input.departmentGroup : existing.departmentGroup;
    if (!VALID_DEPARTMENT_GROUPS.has(departmentGroup)) {
      errors.push('departmentGroup must be one of GV_DAT, GV_SAN, NV_VAN_PHONG, NV_HO_TRO');
    }

    let fixedOffDay = existing.fixedOffDay;
    if (input.fixedOffDay !== undefined) {
      if (input.fixedOffDay === null || input.fixedOffDay === '') {
        fixedOffDay = null;
      } else {
        fixedOffDay = Number(input.fixedOffDay);
        if (!Number.isInteger(fixedOffDay) || fixedOffDay < 0 || fixedOffDay > 6) {
          errors.push('fixedOffDay must be null or an integer between 0 and 6');
        }
      }
    }

    if (errors.length > 0) {
      throw new ValidationError('Invalid employee update', errors);
    }

    const canWorkDay =
      input.canWorkDay !== undefined ? (input.canWorkDay ? 1 : 0) : existing.canWorkDay ? 1 : 0;
    const defaultFullNight =
      input.defaultFullNight !== undefined
        ? input.defaultFullNight
          ? 1
          : 0
        : existing.defaultFullNight
          ? 1
          : 0;
    const canWorkNight = defaultFullNight
      ? 1
      : input.canWorkNight !== undefined
        ? input.canWorkNight
          ? 1
          : 0
        : existing.canWorkNight
          ? 1
          : 0;
    const groupAllowsDat = GROUP_ALLOWS_DAT.get(departmentGroup) ?? false;
    const canDoDat = !groupAllowsDat
      ? 0
      : input.canDoDat !== undefined
        ? input.canDoDat
          ? 1
          : 0
        : input.departmentGroup !== undefined
          ? 1
          : existing.canDoDat
            ? 1
            : 0;
    const requiredOnCollegeExam =
      departmentGroup === 'GV_SAN'
        ? 1
        : input.requiredOnCollegeExam !== undefined
          ? input.requiredOnCollegeExam
            ? 1
            : 0
          : existing.requiredOnCollegeExam
            ? 1
            : 0;
    const active =
      input.active !== undefined ? (input.active ? 1 : 0) : existing.active ? 1 : 0;

    this.db
      .prepare(
        `UPDATE employees
         SET full_name = ?, short_name = ?, display_order = ?, department_group = ?, can_work_day = ?,
             can_work_night = ?, can_do_dat = ?, target_day_shifts = ?, initial_nb_balance = ?,
             annual_leave_quota = ?, initial_leave_used = ?, required_on_college_exam = ?,
             default_full_night = ?, fixed_off_day = ?, active = ?
         WHERE id = ?`
      )
      .run(
        fullName,
        shortName,
        displayOrder,
        departmentGroup,
        canWorkDay,
        canWorkNight,
        canDoDat,
        targetDayShifts,
        initialNbBalance,
        annualLeaveQuota,
        initialLeaveUsed,
        requiredOnCollegeExam,
        defaultFullNight,
        fixedOffDay,
        active,
        existing.id
      );

    if (shortName !== existing.shortName || fullName !== existing.fullName) {
      this.db
        .prepare(
          `UPDATE shift_assignments
           SET custom_label = NULL
           WHERE employee_id = ?
             AND custom_label IS NOT NULL
             AND (custom_label = ? OR custom_label = ?)`
        )
        .run(existing.id, existing.shortName, existing.fullName);
    }

    return this.getEmployeeById(existing.id);
  }

  deleteEmployee(id, { hard = false } = {}) {
    const existing = this.getEmployeeById(id);
    if (hard) {
      this.db.prepare('DELETE FROM employees WHERE id = ?').run(existing.id);
      return { deleted: true, hard: true, id: existing.id };
    }
    this.db.prepare('UPDATE employees SET active = 0 WHERE id = ?').run(existing.id);
    return { deleted: true, hard: false, id: existing.id };
  }

  listConstraints({ includeInactive = false } = {}) {
    const whereClause = includeInactive ? '' : 'WHERE c.active = 1';
    const rows = this.db
      .prepare(
        `SELECT
           c.id,
           c.employee_a_id,
           c.employee_b_id,
           c.rule_type,
           c.note,
           c.active,
           c.created_at,
           ea.full_name AS employee_a_name,
           eb.full_name AS employee_b_name
         FROM off_day_constraints c
         JOIN employees ea ON ea.id = c.employee_a_id
         JOIN employees eb ON eb.id = c.employee_b_id
         ${whereClause}
         ORDER BY c.id ASC`
      )
      .all();

    return rows.map((r) => ({
      id: Number(r.id),
      employeeAId: Number(r.employee_a_id),
      employeeBId: Number(r.employee_b_id),
      employeeAName: r.employee_a_name,
      employeeBName: r.employee_b_name,
      ruleType: r.rule_type,
      note: r.note || '',
      active: Boolean(r.active),
      createdAt: r.created_at
    }));
  }

  getConstraintById(id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      throw new ValidationError('Invalid constraint id', ['id must be a positive integer']);
    }
    const r = this.db
      .prepare(
        `SELECT
           c.id, c.employee_a_id, c.employee_b_id, c.rule_type, c.note, c.active, c.created_at,
           ea.full_name AS employee_a_name, eb.full_name AS employee_b_name
         FROM off_day_constraints c
         JOIN employees ea ON ea.id = c.employee_a_id
         JOIN employees eb ON eb.id = c.employee_b_id
         WHERE c.id = ?`
      )
      .get(numId);
    if (!r) {
      throw new NotFoundError(`Constraint #${numId} not found`);
    }
    return {
      id: Number(r.id),
      employeeAId: Number(r.employee_a_id),
      employeeBId: Number(r.employee_b_id),
      employeeAName: r.employee_a_name,
      employeeBName: r.employee_b_name,
      ruleType: r.rule_type,
      note: r.note || '',
      active: Boolean(r.active),
      createdAt: r.created_at
    };
  }

  createConstraint(input = {}) {
    const aRaw = Number(input.employeeAId);
    const bRaw = Number(input.employeeBId);
    if (!Number.isInteger(aRaw) || aRaw <= 0 || !Number.isInteger(bRaw) || bRaw <= 0) {
      throw new ValidationError('Invalid employee pair', [
        'employeeAId and employeeBId must be valid employee IDs'
      ]);
    }
    if (aRaw === bRaw) {
      throw new ValidationError('Invalid employee pair', [
        'Hai nhân viên trong ràng buộc không được trùng nhau'
      ]);
    }

    const empA = this.getEmployeeById(aRaw);
    const empB = this.getEmployeeById(bRaw);
    const minId = Math.min(empA.id, empB.id);
    const maxId = Math.max(empA.id, empB.id);

    const existing = this.db
      .prepare(
        `SELECT id FROM off_day_constraints
         WHERE employee_a_id = ? AND employee_b_id = ? AND rule_type = 'NO_SAME_DAY_OFF'`
      )
      .get(minId, maxId);
    if (existing) {
      throw new ConflictError(
        `Ràng buộc giữa ${empA.fullName} và ${empB.fullName} đã tồn tại`
      );
    }

    const note = typeof input.note === 'string' ? input.note.trim().slice(0, 200) : '';
    const res = this.db
      .prepare(
        `INSERT INTO off_day_constraints
         (employee_a_id, employee_b_id, rule_type, note, active, created_at)
         VALUES (?, ?, 'NO_SAME_DAY_OFF', ?, 1, ?)`
      )
      .run(minId, maxId, note, new Date().toISOString());

    return this.getConstraintById(Number(res.lastInsertRowid));
  }

  updateConstraint(id, input = {}) {
    const existing = this.getConstraintById(id);
    const note =
      input.note !== undefined
        ? typeof input.note === 'string'
          ? input.note.trim().slice(0, 200)
          : ''
        : existing.note;
    const active =
      input.active !== undefined ? (input.active ? 1 : 0) : existing.active ? 1 : 0;

    this.db
      .prepare('UPDATE off_day_constraints SET note = ?, active = ? WHERE id = ?')
      .run(note, active, existing.id);

    return this.getConstraintById(existing.id);
  }

  deleteConstraint(id) {
    const existing = this.getConstraintById(id);
    this.db.prepare('DELETE FROM off_day_constraints WHERE id = ?').run(existing.id);
    return { deleted: true, id: existing.id };
  }

  listWeeks() {
    return this.db
      .prepare('SELECT week_start FROM weeks ORDER BY week_start DESC')
      .all()
      .map((r) => r.week_start);
  }

  _seedDefaultAssignmentsForWeek(weekStart) {
    // 1. Pre-seed 7/7 default night shifts (e.g. Đồng)
    const defaultNightEmps = this.db
      .prepare('SELECT id FROM employees WHERE active = 1 AND default_full_night = 1')
      .all();
    if (defaultNightEmps.length > 0) {
      const insertNight = this.db.prepare(
        `INSERT OR IGNORE INTO shift_assignments
         (week_start, employee_id, day_index, shift_type, status, custom_label)
         VALUES (?, ?, ?, 'NIGHT', 'NIGHT', NULL)`
      );
      for (const emp of defaultNightEmps) {
        for (let d = 0; d < 7; d++) {
          insertNight.run(weekStart, Number(emp.id), d);
        }
      }
    }

    // 2. Pre-seed fixed-off-day employees (e.g. Vân: Mon–Sat WORK, Sun OFF)
    const fixedOffEmps = this.db
      .prepare(
        'SELECT id, fixed_off_day FROM employees WHERE active = 1 AND can_work_day = 1 AND fixed_off_day IS NOT NULL'
      )
      .all();
    if (fixedOffEmps.length > 0) {
      const insertDay = this.db.prepare(
        `INSERT OR IGNORE INTO shift_assignments
         (week_start, employee_id, day_index, shift_type, status, custom_label)
         VALUES (?, ?, ?, 'DAY', ?, NULL)`
      );
      for (const emp of fixedOffEmps) {
        const offDay = Number(emp.fixed_off_day);
        for (let d = 0; d < 7; d++) {
          insertDay.run(weekStart, Number(emp.id), d, d === offDay ? 'OFF' : 'WORK');
        }
      }
    }

    // 3. Pre-seed any scheduled monthly_events (SH ST / SH CĐ / KTM) for this week's dates
    const dates = getWeekDates(weekStart);
    const weekEvents = this.listMonthlyEventsForDates(dates);
    if (weekEvents.length > 0) {
      const currentRow = this.db
        .prepare('SELECT day_labels_json FROM weeks WHERE week_start = ?')
        .get(weekStart);
      const labels = parseDayLabels(currentRow?.day_labels_json);
      const examDayTypes = {};
      for (const ev of weekEvents) {
        const dIdx = dates.indexOf(ev.eventDate);
        if (dIdx >= 0) {
          labels[String(dIdx)] = ev.label;
          examDayTypes[String(dIdx)] = ev.eventType;
        }
      }
      this.db
        .prepare('UPDATE weeks SET day_labels_json = ?, updated_at = ? WHERE week_start = ?')
        .run(JSON.stringify(labels), new Date().toISOString(), weekStart);

      const activeDayEmps = this.listEmployees({ includeInactive: false }).filter(
        (e) => e.canWorkDay
      );
      const upsertDay = this.db.prepare(
        `INSERT INTO shift_assignments
         (week_start, employee_id, day_index, shift_type, status, custom_label)
         VALUES (?, ?, ?, 'DAY', 'WORK', NULL)
         ON CONFLICT (week_start, employee_id, day_index, shift_type)
         DO UPDATE SET status = CASE
           WHEN shift_assignments.status IN ('WORK', 'DAT', 'LEAVE') THEN shift_assignments.status
           ELSE 'WORK'
         END`
      );
      for (let d = 0; d < 7; d++) {
        for (const emp of activeDayEmps) {
          if (getEmployeeEventRequirementOnDay(emp, d, examDayTypes)) {
            upsertDay.run(weekStart, emp.id, d);
          }
        }
      }
    }
  }

  ensureWeek(rawWeekStart, { seedDefaultNights = true, seedDefaults = seedDefaultNights } = {}) {
    const weekStart = normalizeWeekStart(rawWeekStart);
    const existing = this.db
      .prepare('SELECT * FROM weeks WHERE week_start = ?')
      .get(weekStart);
    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO weeks (week_start, day_labels_json, night_shift_target, notes, updated_at)
           VALUES (?, '{}', 2, '', ?)`
        )
        .run(weekStart, new Date().toISOString());

      // Pre-seed default assignments (Đồng 7/7 NIGHT, Vân Mon–Sat WORK + Sun OFF) for brand-new weeks
      if (seedDefaults) {
        this._seedDefaultAssignmentsForWeek(weekStart);
      }
    }
    return weekStart;
  }

  computeOpeningNbBalances(weekStart, employees) {
    const rows = this.db
      .prepare(
        `SELECT
           employee_id,
           week_start,
           SUM(CASE WHEN status IN ('WORK', 'DAT') THEN 1 ELSE 0 END) AS day_worked,
           SUM(CASE WHEN status = 'NB' THEN 1 ELSE 0 END) AS nb_used
         FROM shift_assignments
         WHERE shift_type = 'DAY' AND week_start < ?
         GROUP BY employee_id, week_start`
      )
      .all(weekStart);

    const deltaByEmp = new Map();
    for (const r of rows) {
      const empId = Number(r.employee_id);
      const earned = Number(r.day_worked) === 7 ? 1 : 0;
      const used = Number(r.nb_used);
      deltaByEmp.set(empId, (deltaByEmp.get(empId) || 0) + (earned - used));
    }

    const opening = {};
    for (const emp of employees) {
      opening[emp.id] = emp.initialNbBalance + (deltaByEmp.get(emp.id) || 0);
    }
    return opening;
  }

  computeAnnualLeaveOtherWeeks(weekStart, year) {
    const minWeekStart = `${year - 1}-12-25`;
    const maxWeekStart = `${year}-12-31`;
    const rows = this.db
      .prepare(
        `SELECT employee_id, week_start, day_index
         FROM shift_assignments
         WHERE shift_type = 'DAY'
           AND status = 'LEAVE'
           AND week_start >= ?
           AND week_start <= ?
           AND week_start != ?`
      )
      .all(minWeekStart, maxWeekStart, weekStart);

    const counts = {};
    for (const r of rows) {
      const exactDate = addDays(r.week_start, Number(r.day_index));
      if (Number(exactDate.slice(0, 4)) === year) {
        const empId = Number(r.employee_id);
        counts[empId] = (counts[empId] || 0) + 1;
      }
    }
    return counts;
  }

  _loadGridsForWeek(weekStart) {
    const rows = this.db
      .prepare(
        `SELECT employee_id, day_index, shift_type, status, custom_label
         FROM shift_assignments
         WHERE week_start = ?`
      )
      .all(weekStart);

    const dayGrid = {};
    const nightGrid = {};
    const nightLabels = {};
    const referencedEmpIds = new Set();

    for (const r of rows) {
      const empId = Number(r.employee_id);
      const day = Number(r.day_index);
      referencedEmpIds.add(empId);

      if (r.shift_type === 'DAY') {
        if (!dayGrid[empId]) dayGrid[empId] = {};
        dayGrid[empId][day] = {
          status: r.status,
          customLabel: r.custom_label ?? null
        };
      } else if (r.shift_type === 'NIGHT' && r.status === 'NIGHT') {
        if (!nightGrid[empId]) nightGrid[empId] = {};
        nightGrid[empId][day] = true;
        if (r.custom_label) {
          if (!nightLabels[empId]) nightLabels[empId] = {};
          nightLabels[empId][day] = r.custom_label;
        }
      }
    }

    return { dayGrid, nightGrid, nightLabels, referencedEmpIds };
  }

  getWeekRoster(rawWeekStart) {
    const weekStart = normalizeWeekStart(rawWeekStart);
    const weekRow = this.db
      .prepare('SELECT * FROM weeks WHERE week_start = ?')
      .get(weekStart);

    const meta = weekRow
      ? {
          dayLabels: parseDayLabels(weekRow.day_labels_json),
          nightShiftTarget: Number(weekRow.night_shift_target),
          notes: weekRow.notes || ''
        }
      : {
          dayLabels: {},
          nightShiftTarget: 2,
          notes: ''
        };

    const { dayGrid, nightGrid, nightLabels, referencedEmpIds } = this._loadGridsForWeek(weekStart);

    // Show only active employees on the schedule grid (never show deleted/hidden employees as ghost duplicate rows)
    const employees = this.listEmployees({ includeInactive: false });

    // For brand-new unsaved weeks, preview default assignments:
    // - defaultFullNight staff (e.g. Đồng) as 7/7 NIGHT
    // - fixedOffDay staff (e.g. Vân, fixedOffDay = 6) as Mon–Sat WORK + Sun OFF
    if (!weekRow) {
      for (const emp of employees) {
        if (!emp.active) continue;
        if (emp.defaultFullNight) {
          if (!nightGrid[emp.id]) nightGrid[emp.id] = {};
          for (let d = 0; d < 7; d++) {
            nightGrid[emp.id][d] = true;
          }
        }
        if (emp.canWorkDay && emp.fixedOffDay !== null && emp.fixedOffDay !== undefined) {
          if (!dayGrid[emp.id]) dayGrid[emp.id] = {};
          const offDay = Number(emp.fixedOffDay);
          for (let d = 0; d < 7; d++) {
            dayGrid[emp.id][d] = {
              status: d === offDay ? 'OFF' : 'WORK',
              customLabel: null
            };
          }
        }
      }
    }

    const dates = getWeekDates(weekStart);

    // Merge pre-scheduled monthly_events (FR-025) for this week's dates on brand-new unsaved weeks
    if (!weekRow) {
      const weekEvents = this.listMonthlyEventsForDates(dates);
      const scheduledTypes = {};
      for (const ev of weekEvents) {
        const dIdx = dates.indexOf(ev.eventDate);
        if (dIdx >= 0) {
          meta.dayLabels[String(dIdx)] = ev.label;
          scheduledTypes[String(dIdx)] = ev.eventType;
        }
      }
      if (Object.keys(scheduledTypes).length > 0) {
        for (let d = 0; d < 7; d++) {
          for (const emp of employees) {
            if (!emp.active || !emp.canWorkDay) continue;
            if (getEmployeeEventRequirementOnDay(emp, d, scheduledTypes)) {
              if (!dayGrid[emp.id]) dayGrid[emp.id] = {};
              const cur = dayGrid[emp.id][d];
              if (!cur || (cur.status !== 'DAT' && cur.status !== 'LEAVE')) {
                dayGrid[emp.id][d] = { status: 'WORK', customLabel: cur?.customLabel ?? null };
              }
            }
          }
        }
      }
    }
    const leaveYear = Number(weekStart.slice(0, 4));
    const examDayTypes = getExamDayTypesFromLabels(meta.dayLabels);
    const examDays = getExamDaysFromLabels(meta.dayLabels);
    const openingNbByEmployee = this.computeOpeningNbBalances(weekStart, employees);
    const annualLeaveOtherWeeksByEmployee = this.computeAnnualLeaveOtherWeeks(weekStart, leaveYear);
    const constraints = this.listConstraints({ includeInactive: false });
    const evaluation = evaluateWeek({
      employees,
      dayGrid,
      nightGrid,
      openingNbByEmployee,
      nightShiftTarget: meta.nightShiftTarget,
      constraints,
      annualLeaveOtherWeeksByEmployee,
      leaveYear,
      weekDates: dates,
      examDays,
      examDayTypes
    });

    const undoMeta = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt,
                (SELECT action_label FROM week_snapshots WHERE week_start = ? ORDER BY id DESC LIMIT 1) AS last_label
         FROM week_snapshots
         WHERE week_start = ?`
      )
      .get(weekStart, weekStart);

    const pendingReqRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM leave_requests WHERE status = 'PENDING'")
      .get();

    return {
      weekStart,
      dates,
      exists: Boolean(weekRow),
      undoCount: Number(undoMeta?.cnt || 0),
      lastUndoLabel: undoMeta?.last_label || null,
      pendingLeaveRequestCount: Number(pendingReqRow?.cnt || 0),
      meta: {
        ...meta,
        examDays,
        examDayTypes
      },
      groups: this.listGroups(),
      employees,
      constraints,
      dayGrid,
      nightGrid,
      nightLabels,
      evaluation
    };
  }

  updateWeekMeta(rawWeekStart, input = {}) {
    const weekStart = this.ensureWeek(rawWeekStart);
    const current = this.db
      .prepare('SELECT * FROM weeks WHERE week_start = ?')
      .get(weekStart);

    const errors = [];
    let dayLabels = parseDayLabels(current.day_labels_json);
    if (input.dayLabels !== undefined) {
      if (input.dayLabels === null || typeof input.dayLabels !== 'object' || Array.isArray(input.dayLabels)) {
        errors.push('dayLabels must be an object mapping dayIndex "0".."6" to string');
      } else {
        const cleaned = {};
        for (const [k, v] of Object.entries(input.dayLabels)) {
          const idx = Number(k);
          if (!Number.isInteger(idx) || idx < 0 || idx > 6) {
            errors.push(`Invalid dayLabels key '${k}'`);
            continue;
          }
          const text = typeof v === 'string' ? v.trim() : '';
          if (text.length > 30) {
            errors.push(`dayLabels['${k}'] must be <= 30 characters`);
          } else if (text.length > 0) {
            cleaned[String(idx)] = text;
          }
        }
        dayLabels = cleaned;
      }
    }

    const nightShiftTarget =
      input.nightShiftTarget !== undefined
        ? Number(input.nightShiftTarget)
        : Number(current.night_shift_target);
    if (!Number.isInteger(nightShiftTarget) || nightShiftTarget < 0 || nightShiftTarget > 20) {
      errors.push('nightShiftTarget must be an integer between 0 and 20');
    }

    const notes =
      input.notes !== undefined
        ? typeof input.notes === 'string'
          ? input.notes
          : String(input.notes)
        : current.notes || '';
    if (notes.length > 2000) {
      errors.push('notes must be <= 2000 characters');
    }

    if (errors.length > 0) {
      throw new ValidationError('Invalid week metadata', errors);
    }

    const prevDayLabels = parseDayLabels(current.day_labels_json);
    const prevExamTypes = getExamDayTypesFromLabels(prevDayLabels);

    this.db
      .prepare(
        `UPDATE weeks
         SET day_labels_json = ?, night_shift_target = ?, notes = ?, updated_at = ?
         WHERE week_start = ?`
      )
      .run(JSON.stringify(dayLabels), nightShiftTarget, notes, new Date().toISOString(), weekStart);

    // If any day was newly marked as Sát hạch (FULL or COLLEGE), auto-fill the required staff!
    const nextExamTypes = getExamDayTypesFromLabels(dayLabels);
    let autoFilledCount = 0;
    if (input.autoFillExamDays !== false) {
      for (const [dayKey, examType] of Object.entries(nextExamTypes)) {
        if (prevExamTypes[dayKey] !== examType) {
          autoFilledCount += this._fillWorkForExamDay(weekStart, Number(dayKey), examType);
        }
      }
    }

    const roster = this.getWeekRoster(weekStart);
    return autoFilledCount > 0 ? { ...roster, autoFilledCount } : roster;
  }

  _fillWorkForExamDay(weekStart, dayIndex, examType = 'FULL') {
    const activeEmployees = this.listEmployees({ includeInactive: false }).filter(
      (e) => e.canWorkDay
    );
    const { dayGrid } = this._loadGridsForWeek(weekStart);
    const singleDayMap = { [String(dayIndex)]: examType };

    // Check dayIndex AND dayIndex - 1 (for Diệp/Thúy prep day immediately preceding the event)
    const daysToCheck = dayIndex > 0 ? [dayIndex - 1, dayIndex] : [dayIndex];
    const updates = [];

    for (const d of daysToCheck) {
      for (const emp of activeEmployees) {
        const req = getEmployeeEventRequirementOnDay(emp, d, singleDayMap);
        if (!req) continue;
        const cur = dayGrid[emp.id]?.[d];
        if (cur && (cur.status === 'WORK' || cur.status === 'DAT' || cur.status === 'LEAVE')) {
          continue;
        }
        updates.push({
          employeeId: emp.id,
          dayIndex: d,
          shiftType: 'DAY',
          status: 'WORK',
          customLabel: cur?.customLabel ?? null
        });
      }
    }

    if (updates.length > 0) {
      this.batchUpsertCells(weekStart, updates);
    }
    return updates.length;
  }

  setExamDay(rawWeekStart, { dayIndex, enabled = true, examType = null, label = null } = {}) {
    const validDay = validateDayIndex(Number(dayIndex));
    const weekStart = this.ensureWeek(rawWeekStart);
    const current = this.db
      .prepare('SELECT day_labels_json FROM weeks WHERE week_start = ?')
      .get(weekStart);
    const nextLabels = parseDayLabels(current.day_labels_json);

    let autoFilledCount = 0;
    let resolvedType = null;
    if (enabled) {
      resolvedType = VALID_EXAM_TYPES.has(examType)
        ? examType
        : getDayExamType(label) || 'FULL';
      const defaultLabel =
        resolvedType === 'COLLEGE' ? 'SH CĐ' : resolvedType === 'KTM' ? 'KTM' : 'SH ST';
      const cleanLabel =
        typeof label === 'string' && label.trim().length > 0
          ? label.trim().slice(0, 30)
          : defaultLabel;
      nextLabels[String(validDay)] =
        getDayExamType(cleanLabel) === resolvedType ? cleanLabel : defaultLabel;

      this.db
        .prepare('UPDATE weeks SET day_labels_json = ?, updated_at = ? WHERE week_start = ?')
        .run(JSON.stringify(nextLabels), new Date().toISOString(), weekStart);
      autoFilledCount = this._fillWorkForExamDay(weekStart, validDay, resolvedType);
    } else {
      if (isExamDayLabel(nextLabels[String(validDay)])) {
        delete nextLabels[String(validDay)];
      }
      this.db
        .prepare('UPDATE weeks SET day_labels_json = ?, updated_at = ? WHERE week_start = ?')
        .run(JSON.stringify(nextLabels), new Date().toISOString(), weekStart);
    }

    return {
      ...this.getWeekRoster(weekStart),
      examType: resolvedType,
      autoFilledCount
    };
  }

  batchUpsertCells(rawWeekStart, updates) {
    if (!Array.isArray(updates) || updates.length === 0) {
      throw new ValidationError('Invalid updates payload', ['updates must be a non-empty array']);
    }

    const weekStart = normalizeWeekStart(rawWeekStart);
    const empById = new Map(
      this.db
        .prepare('SELECT id, full_name, can_do_dat FROM employees')
        .all()
        .map((r) => [Number(r.id), { id: Number(r.id), fullName: r.full_name, canDoDat: Boolean(r.can_do_dat) }])
    );

    const normalized = [];
    for (let i = 0; i < updates.length; i++) {
      const u = updates[i] || {};
      const employeeId = Number(u.employeeId);
      const empInfo = empById.get(employeeId);
      if (!empInfo) {
        throw new NotFoundError(`Employee #${u.employeeId} not found`);
      }
      const dayIndex = validateDayIndex(Number(u.dayIndex));
      const shiftType = u.shiftType;
      if (shiftType !== 'DAY' && shiftType !== 'NIGHT') {
        throw new ValidationError('Invalid shiftType', [
          `updates[${i}].shiftType must be 'DAY' or 'NIGHT'`
        ]);
      }

      if (shiftType === 'DAY' && !VALID_DAY_STATUSES.has(u.status)) {
        throw new ValidationError('Invalid DAY status', [
          `updates[${i}].status must be one of WORK, DAT, OFF, NB, LEAVE`
        ]);
      }
      if (shiftType === 'DAY' && u.status === 'DAT' && !empInfo.canDoDat) {
        throw new ValidationError('DAT not allowed for employee group', [
          `Nhân viên '${empInfo.fullName}' thuộc nhóm không có lựa chọn chạy DAT`
        ]);
      }
      if (shiftType === 'NIGHT' && !VALID_NIGHT_STATUSES.has(u.status)) {
        throw new ValidationError('Invalid NIGHT status', [
          `updates[${i}].status must be NIGHT or NONE`
        ]);
      }

      const customLabel =
        u.customLabel !== undefined && u.customLabel !== null && String(u.customLabel).trim() !== ''
          ? String(u.customLabel).trim().slice(0, 40)
          : null;

      normalized.push({ employeeId, dayIndex, shiftType, status: u.status, customLabel });
    }

    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.ensureWeek(weekStart);

      const upsertStmt = this.db.prepare(
        `INSERT INTO shift_assignments (week_start, employee_id, day_index, shift_type, status, custom_label)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (week_start, employee_id, day_index, shift_type)
         DO UPDATE SET status = excluded.status, custom_label = excluded.custom_label`
      );
      const deleteStmt = this.db.prepare(
        `DELETE FROM shift_assignments
         WHERE week_start = ? AND employee_id = ? AND day_index = ? AND shift_type = ?`
      );

      for (const item of normalized) {
        if (item.shiftType === 'NIGHT' && item.status === 'NONE') {
          deleteStmt.run(weekStart, item.employeeId, item.dayIndex, 'NIGHT');
        } else {
          upsertStmt.run(
            weekStart,
            item.employeeId,
            item.dayIndex,
            item.shiftType,
            item.status,
            item.customLabel
          );
        }
      }

      this.db
        .prepare('UPDATE weeks SET updated_at = ? WHERE week_start = ?')
        .run(now, weekStart);

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getWeekRoster(weekStart);
  }

  autoGenerateWeek(rawWeekStart, options = {}) {
    const weekStart = normalizeWeekStart(rawWeekStart);
    const prevWeekStart = addWeeks(weekStart, -1);

    const employees = this.listEmployees({ includeInactive: false });
    const { dayGrid: existingDayGrid } = this._loadGridsForWeek(weekStart);
    const { dayGrid: prevWeekDayGrid, nightGrid: prevWeekNightGrid } =
      this._loadGridsForWeek(prevWeekStart);

    const openingNbByEmployee = this.computeOpeningNbBalances(weekStart, employees);
    const constraints = this.listConstraints({ includeInactive: false });

    this.ensureWeek(weekStart);
    this._saveWeekSnapshot(weekStart, 'Trước khi tự động xếp lịch');
    const weekRow = this.db
      .prepare('SELECT day_labels_json, night_shift_target FROM weeks WHERE week_start = ?')
      .get(weekStart);
    const dayLabels = parseDayLabels(weekRow?.day_labels_json);

    const nightShiftTarget =
      options.nightShiftTarget !== undefined
        ? Number(options.nightShiftTarget)
        : Number(weekRow?.night_shift_target ?? 2);
    if (!Number.isInteger(nightShiftTarget) || nightShiftTarget < 0 || nightShiftTarget > 20) {
      throw new ValidationError('Invalid nightShiftTarget', [
        'nightShiftTarget must be an integer between 0 and 20'
      ]);
    }

    let targetGroups = null;
    if (options.targetGroups !== undefined && options.targetGroups !== null) {
      if (!Array.isArray(options.targetGroups) || options.targetGroups.length === 0) {
        throw new ValidationError('Invalid targetGroups', [
          'targetGroups must be a non-empty array of valid department group codes'
        ]);
      }
      const uniqueGroups = [...new Set(options.targetGroups)];
      for (const code of uniqueGroups) {
        if (!VALID_DEPARTMENT_GROUPS.has(code)) {
          throw new ValidationError('Invalid targetGroups', [
            `Unknown department group '${code}'`
          ]);
        }
      }
      targetGroups = uniqueGroups;
    }

    let examDayTypes;
    if (options.examDayTypes && typeof options.examDayTypes === 'object') {
      examDayTypes = {};
      for (const [k, v] of Object.entries(options.examDayTypes)) {
        const d = validateDayIndex(Number(k));
        if (VALID_EXAM_TYPES.has(v)) {
          examDayTypes[String(d)] = v;
        }
      }
      for (let d = 0; d < 7; d++) {
        const t = examDayTypes[String(d)];
        if (t === 'FULL') {
          if (getDayExamType(dayLabels[String(d)]) !== 'FULL') {
            dayLabels[String(d)] = 'SH ST';
          }
        } else if (t === 'COLLEGE') {
          if (getDayExamType(dayLabels[String(d)]) !== 'COLLEGE') {
            dayLabels[String(d)] = 'SH CĐ';
          }
        } else if (t === 'KTM') {
          if (getDayExamType(dayLabels[String(d)]) !== 'KTM') {
            dayLabels[String(d)] = 'KTM';
          }
        } else if (isExamDayLabel(dayLabels[String(d)])) {
          delete dayLabels[String(d)];
        }
      }
    } else if (Array.isArray(options.examDays)) {
      examDayTypes = {};
      const normalizedExamDays = [...new Set(options.examDays.map((d) => validateDayIndex(Number(d))))].sort(
        (a, b) => a - b
      );
      const examSet = new Set(normalizedExamDays);
      for (let d = 0; d < 7; d++) {
        if (examSet.has(d)) {
          examDayTypes[String(d)] = 'FULL';
          if (getDayExamType(dayLabels[String(d)]) !== 'FULL') {
            dayLabels[String(d)] = 'SH ST';
          }
        } else if (isExamDayLabel(dayLabels[String(d)])) {
          delete dayLabels[String(d)];
        }
      }
    } else {
      examDayTypes = getExamDayTypesFromLabels(dayLabels);
    }

    const approvedRequestsByEmp = this.getApprovedLeaveRequestsMapForWeek(weekStart);

    const { updates, generationSummary } = generateWeeklySchedule({
      employees,
      existingDayGrid,
      prevWeekDayGrid,
      prevWeekNightGrid,
      openingNbByEmployee,
      constraints,
      examDayTypes,
      options: {
        preserveSpecialCells: options.preserveSpecialCells !== false,
        autoUseNb: options.autoUseNb !== false,
        avoidWeekendOff: options.avoidWeekendOff !== false,
        nightShiftTarget,
        generateNightShifts: options.generateNightShifts !== false,
        targetGroups,
        approvedRequestsByEmp
      }
    });

    this.updateWeekMeta(weekStart, {
      dayLabels,
      nightShiftTarget,
      autoFillExamDays: false
    });
    if (updates.length > 0) {
      this.batchUpsertCells(weekStart, updates);
    }

    // Even when auto-scheduling a single group (e.g. Group 3 NV_VAN_PHONG),
    // always ensure required staff from other groups (e.g. GV chạy DAT, GV trong sân, Diệp/Thúy)
    // are filled to WORK on every Sát hạch (SH ST / SH CĐ) and KTM day in the week!
    for (const [dayKey, examType] of Object.entries(examDayTypes)) {
      this._fillWorkForExamDay(weekStart, Number(dayKey), examType);
    }

    const roster = this.getWeekRoster(weekStart);

    return {
      ...roster,
      generationSummary
    };
  }

  copyFromWeek(rawTargetWeekStart, rawSourceWeekStart) {
    const targetWeekStart = normalizeWeekStart(rawTargetWeekStart, 'weekStart');
    const sourceWeekStart = normalizeWeekStart(rawSourceWeekStart, 'sourceWeekStart');

    const sourceWeek = this.db
      .prepare('SELECT * FROM weeks WHERE week_start = ?')
      .get(sourceWeekStart);
    const sourceRows = this.db
      .prepare(
        `SELECT sa.employee_id, sa.day_index, sa.shift_type, sa.status, sa.custom_label
         FROM shift_assignments sa
         JOIN employees e ON e.id = sa.employee_id
         WHERE sa.week_start = ? AND e.active = 1`
      )
      .all(sourceWeekStart);

    if (!sourceWeek && sourceRows.length === 0) {
      throw new NotFoundError(`Source week ${sourceWeekStart} has no saved schedule`);
    }

    const now = new Date().toISOString();
    this.ensureWeek(targetWeekStart);
    this._saveWeekSnapshot(targetWeekStart, `Trước khi chép từ tuần ${sourceWeekStart}`);
    this.db.exec('BEGIN');
    try {
      if (sourceWeek) {
        this.db
          .prepare(
            `UPDATE weeks
             SET day_labels_json = ?, night_shift_target = ?, updated_at = ?
             WHERE week_start = ?`
          )
          .run(sourceWeek.day_labels_json, sourceWeek.night_shift_target, now, targetWeekStart);
      }
      this.db
        .prepare('DELETE FROM shift_assignments WHERE week_start = ?')
        .run(targetWeekStart);

      const insertStmt = this.db.prepare(
        `INSERT INTO shift_assignments (week_start, employee_id, day_index, shift_type, status, custom_label)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const r of sourceRows) {
        insertStmt.run(
          targetWeekStart,
          r.employee_id,
          r.day_index,
          r.shift_type,
          r.status,
          r.custom_label
        );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getWeekRoster(targetWeekStart);
  }

  clearWeekShifts(rawWeekStart) {
    const weekStart = this.ensureWeek(rawWeekStart, { seedDefaults: false });
    this._saveWeekSnapshot(weekStart, 'Trước khi xóa trắng tuần');
    this.db.exec('BEGIN');
    try {
      this.db.prepare('DELETE FROM shift_assignments WHERE week_start = ?').run(weekStart);
      this._seedDefaultAssignmentsForWeek(weekStart);
      this.db
        .prepare('UPDATE weeks SET updated_at = ? WHERE week_start = ?')
        .run(new Date().toISOString(), weekStart);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return this.getWeekRoster(weekStart);
  }

  _saveWeekSnapshot(weekStart, actionLabel) {
    const weekRow = this.db
      .prepare('SELECT day_labels_json, night_shift_target, notes FROM weeks WHERE week_start = ?')
      .get(weekStart);
    const assignments = this.db
      .prepare(
        `SELECT employee_id, day_index, shift_type, status, custom_label
         FROM shift_assignments
         WHERE week_start = ?`
      )
      .all(weekStart)
      .map((r) => ({
        employeeId: Number(r.employee_id),
        dayIndex: Number(r.day_index),
        shiftType: r.shift_type,
        status: r.status,
        customLabel: r.custom_label ?? null
      }));

    const payload = {
      meta: weekRow
        ? {
            dayLabelsJson: weekRow.day_labels_json || '{}',
            nightShiftTarget: Number(weekRow.night_shift_target ?? 2),
            notes: weekRow.notes || ''
          }
        : {
            dayLabelsJson: '{}',
            nightShiftTarget: 2,
            notes: ''
          },
      assignments
    };

    this.db
      .prepare(
        `INSERT INTO week_snapshots (week_start, action_label, snapshot_json, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(weekStart, actionLabel, JSON.stringify(payload), new Date().toISOString());

    // Keep at most 15 most recent snapshots per week
    this.db
      .prepare(
        `DELETE FROM week_snapshots
         WHERE week_start = ?
           AND id NOT IN (
             SELECT id FROM week_snapshots
             WHERE week_start = ?
             ORDER BY id DESC
             LIMIT 15
           )`
      )
      .run(weekStart, weekStart);
  }

  undoLastWeekAction(rawWeekStart) {
    const weekStart = normalizeWeekStart(rawWeekStart);
    const snap = this.db
      .prepare(
        `SELECT id, action_label, snapshot_json, created_at
         FROM week_snapshots
         WHERE week_start = ?
         ORDER BY id DESC
         LIMIT 1`
      )
      .get(weekStart);
    if (!snap) {
      throw new NotFoundError(`Không còn bản lịch trước đó để hoàn tác cho tuần ${weekStart}`);
    }

    let parsed;
    try {
      parsed = JSON.parse(snap.snapshot_json);
    } catch {
      throw new ValidationError('Invalid snapshot payload', ['Snapshot data is corrupted']);
    }

    const now = new Date().toISOString();
    this.ensureWeek(weekStart, { seedDefaults: false });
    this.db.exec('BEGIN');
    try {
      if (parsed.meta) {
        this.db
          .prepare(
            `UPDATE weeks
             SET day_labels_json = ?, night_shift_target = ?, notes = ?, updated_at = ?
             WHERE week_start = ?`
          )
          .run(
            parsed.meta.dayLabelsJson || '{}',
            Number(parsed.meta.nightShiftTarget ?? 2),
            parsed.meta.notes || '',
            now,
            weekStart
          );
      }
      this.db.prepare('DELETE FROM shift_assignments WHERE week_start = ?').run(weekStart);
      const validEmpIds = new Set(
        this.db
          .prepare('SELECT id FROM employees')
          .all()
          .map((r) => Number(r.id))
      );
      const insertStmt = this.db.prepare(
        `INSERT INTO shift_assignments
         (week_start, employee_id, day_index, shift_type, status, custom_label)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const a of parsed.assignments || []) {
        if (!validEmpIds.has(Number(a.employeeId))) continue;
        insertStmt.run(
          weekStart,
          Number(a.employeeId),
          Number(a.dayIndex),
          a.shiftType,
          a.status,
          a.customLabel ?? null
        );
      }
      this.db.prepare('DELETE FROM week_snapshots WHERE id = ?').run(snap.id);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      ...this.getWeekRoster(weekStart),
      restoredFrom: snap.action_label,
      restoredAt: snap.created_at
    };
  }

  listMonthlyEvents({ month = null } = {}) {
    let rows;
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      rows = this.db
        .prepare(
          `SELECT * FROM monthly_events
           WHERE event_date >= ? AND event_date <= ?
           ORDER BY event_date ASC`
        )
        .all(`${month}-01`, `${month}-31`);
    } else {
      rows = this.db
        .prepare('SELECT * FROM monthly_events ORDER BY event_date ASC')
        .all();
    }
    return rows.map((r) => ({
      eventDate: r.event_date,
      eventType: r.event_type,
      label: r.label,
      note: r.note || '',
      updatedAt: r.updated_at
    }));
  }

  listMonthlyEventsForDates(dates = []) {
    if (!Array.isArray(dates) || dates.length === 0) return [];
    const minD = dates[0];
    const maxD = dates[dates.length - 1];
    const rows = this.db
      .prepare(
        `SELECT * FROM monthly_events
         WHERE event_date >= ? AND event_date <= ?
         ORDER BY event_date ASC`
      )
      .all(minD, maxD);
    return rows.map((r) => ({
      eventDate: r.event_date,
      eventType: r.event_type,
      label: r.label,
      note: r.note || '',
      updatedAt: r.updated_at
    }));
  }

  upsertMonthlyEvent(rawDate, input = {}) {
    if (typeof rawDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      throw new ValidationError('Invalid eventDate', ['eventDate must be YYYY-MM-DD']);
    }
    const eventType = input.eventType;
    if (!VALID_EXAM_TYPES.has(eventType)) {
      throw new ValidationError('Invalid eventType', [
        'eventType must be one of FULL, COLLEGE, KTM'
      ]);
    }
    const defaultLabel =
      eventType === 'COLLEGE' ? 'SH CĐ' : eventType === 'KTM' ? 'KTM' : 'SH ST';
    const label =
      typeof input.label === 'string' && input.label.trim().length > 0
        ? input.label.trim().slice(0, 30)
        : defaultLabel;
    const note = typeof input.note === 'string' ? input.note.trim().slice(0, 200) : '';
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO monthly_events (event_date, event_type, label, note, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (event_date)
         DO UPDATE SET event_type = excluded.event_type, label = excluded.label, note = excluded.note, updated_at = excluded.updated_at`
      )
      .run(rawDate, eventType, label, note, now);

    // If the week containing this date already exists in `weeks`, immediately sync its label & required staff!
    const weekStart = normalizeWeekStart(rawDate);
    const existingWeek = this.db
      .prepare('SELECT week_start FROM weeks WHERE week_start = ?')
      .get(weekStart);
    if (existingWeek) {
      const dates = getWeekDates(weekStart);
      const dayIndex = dates.indexOf(rawDate);
      if (dayIndex >= 0) {
        this.setExamDay(weekStart, { dayIndex, enabled: true, examType: eventType, label });
      }
    }

    return {
      event: { eventDate: rawDate, eventType, label, note, updatedAt: now },
      events: this.listMonthlyEvents({ month: rawDate.slice(0, 7) })
    };
  }

  deleteMonthlyEvent(rawDate) {
    if (typeof rawDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      throw new ValidationError('Invalid eventDate', ['eventDate must be YYYY-MM-DD']);
    }
    this.db.prepare('DELETE FROM monthly_events WHERE event_date = ?').run(rawDate);

    // If the week containing this date already exists in `weeks`, clear its exam label
    const weekStart = normalizeWeekStart(rawDate);
    const existingWeek = this.db
      .prepare('SELECT week_start FROM weeks WHERE week_start = ?')
      .get(weekStart);
    if (existingWeek) {
      const dates = getWeekDates(weekStart);
      const dayIndex = dates.indexOf(rawDate);
      if (dayIndex >= 0) {
        this.setExamDay(weekStart, { dayIndex, enabled: false });
      }
    }

    return {
      deleted: true,
      eventDate: rawDate,
      events: this.listMonthlyEvents({ month: rawDate.slice(0, 7) })
    };
  }

  listLeaveRequests({ weekStart = null, status = null } = {}) {
    const clauses = [];
    const params = [];
    if (weekStart) {
      clauses.push('lr.week_start = ?');
      params.push(normalizeWeekStart(weekStart));
    }
    if (status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      clauses.push('lr.status = ?');
      params.push(status);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT lr.*, e.full_name AS employee_name, e.short_name AS employee_short_name, e.department_group
         FROM leave_requests lr
         JOIN employees e ON e.id = lr.employee_id
         ${whereSql}
         ORDER BY CASE lr.status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, lr.created_at DESC`
      )
      .all(...params);
    return rows.map((r) => ({
      id: Number(r.id),
      employeeId: Number(r.employee_id),
      employeeName: r.employee_name,
      employeeShortName: r.employee_short_name,
      departmentGroup: r.department_group || 'NV_VAN_PHONG',
      requestDate: r.request_date,
      weekStart: r.week_start,
      dayIndex: Number(r.day_index),
      requestType: r.request_type,
      reason: r.reason || '',
      status: r.status,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at || null
    }));
  }

  getApprovedLeaveRequestsMapForWeek(weekStart) {
    const rows = this.db
      .prepare(
        `SELECT employee_id, day_index, request_type
         FROM leave_requests
         WHERE week_start = ? AND status = 'APPROVED'`
      )
      .all(weekStart);
    const map = {};
    for (const r of rows) {
      const empId = Number(r.employee_id);
      if (!map[empId]) map[empId] = {};
      map[empId][Number(r.day_index)] = r.request_type;
    }
    return map;
  }

  createLeaveRequest(input = {}) {
    const empId = Number(input.employeeId);
    const emp = this.getEmployeeById(empId);
    if (!emp.active) {
      throw new ValidationError('Nhân viên không hoạt động', ['Nhân viên này hiện đang bị ẩn']);
    }
    const requestDate = typeof input.requestDate === 'string' ? input.requestDate.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestDate)) {
      throw new ValidationError('Ngày xin nghỉ không hợp lệ', ['requestDate phải có định dạng YYYY-MM-DD']);
    }
    const requestType = input.requestType;
    if (!['LEAVE', 'OFF', 'NB'].includes(requestType)) {
      throw new ValidationError('Loại xin nghỉ không hợp lệ', [
        'requestType phải là LEAVE (Nghỉ phép P), OFF (Nghỉ ngày trong tuần), hoặc NB (Nghỉ bù)'
      ]);
    }
    const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 300) : '';
    if (reason.length < 1) {
      throw new ValidationError('Thiếu lý do xin nghỉ', ['Vui lòng nhập lý do xin nghỉ']);
    }

    const weekStart = normalizeWeekStart(requestDate);
    const dates = getWeekDates(weekStart);
    const dayIndex = dates.indexOf(requestDate);
    if (dayIndex < 0) {
      throw new ValidationError('Ngày xin nghỉ không hợp lệ', ['Không xác định được thứ trong tuần']);
    }

    const duplicate = this.db
      .prepare(
        `SELECT id FROM leave_requests
         WHERE employee_id = ? AND request_date = ? AND status IN ('PENDING', 'APPROVED')`
      )
      .get(emp.id, requestDate);
    if (duplicate) {
      throw new ConflictError(
        `${emp.fullName} đã có đơn xin nghỉ ngày ${requestDate.split('-').reverse().join('/')} rồi.`
      );
    }

    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO leave_requests
         (employee_id, request_date, week_start, day_index, request_type, reason, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)`
      )
      .run(emp.id, requestDate, weekStart, dayIndex, requestType, reason, now);

    return this.listLeaveRequests().find((r) => r.id === Number(res.lastInsertRowid));
  }

  reviewLeaveRequest(id, input = {}) {
    const numId = Number(id);
    const row = this.db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(numId);
    if (!row) {
      throw new NotFoundError(`Không tìm thấy đơn xin nghỉ #${numId}`);
    }
    const status = input.status;
    if (status !== 'APPROVED' && status !== 'REJECTED') {
      throw new ValidationError('Trạng thái duyệt không hợp lệ', [
        'status phải là APPROVED hoặc REJECTED'
      ]);
    }

    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE leave_requests SET status = ?, reviewed_at = ? WHERE id = ?')
      .run(status, now, numId);

    // When APPROVED, immediately apply the requested LEAVE / OFF / NB onto that week's schedule
    // AND auto-fill the employee's remaining empty days in that week as WORK (respecting fixedOffDay)!
    if (status === 'APPROVED') {
      const empId = Number(row.employee_id);
      const reqDay = Number(row.day_index);
      const emp = this.getEmployeeById(empId);
      const existingRows = this.db
        .prepare(
          `SELECT day_index, status FROM shift_assignments
           WHERE week_start = ? AND employee_id = ? AND shift_type = 'DAY'`
        )
        .all(row.week_start, empId);
      const existingByDay = new Map(existingRows.map((r) => [Number(r.day_index), r.status]));

      const updates = [
        {
          employeeId: empId,
          dayIndex: reqDay,
          shiftType: 'DAY',
          status: row.request_type,
          customLabel: null
        }
      ];

      if (emp.canWorkDay) {
        for (let d = 0; d < 7; d += 1) {
          if (d === reqDay) continue;
          if (existingByDay.has(d)) continue;
          const fillStatus =
            emp.fixedOffDay !== null && emp.fixedOffDay !== undefined && Number(emp.fixedOffDay) === d
              ? 'OFF'
              : 'WORK';
          updates.push({
            employeeId: empId,
            dayIndex: d,
            shiftType: 'DAY',
            status: fillStatus,
            customLabel: null
          });
        }
      }

      this.batchUpsertCells(row.week_start, updates);
    }

    return this.listLeaveRequests().find((r) => r.id === numId);
  }

  deleteLeaveRequest(id) {
    const numId = Number(id);
    const row = this.db.prepare('SELECT id FROM leave_requests WHERE id = ?').get(numId);
    if (!row) {
      throw new NotFoundError(`Không tìm thấy đơn xin nghỉ #${numId}`);
    }
    this.db.prepare('DELETE FROM leave_requests WHERE id = ?').run(numId);
    return { deleted: true, id: numId };
  }

  exportFullBackup() {
    const departmentGroups = this.db
      .prepare('SELECT * FROM department_groups ORDER BY display_order ASC')
      .all();
    const employees = this.db
      .prepare('SELECT * FROM employees ORDER BY id ASC')
      .all();
    const constraints = this.db
      .prepare('SELECT * FROM off_day_constraints ORDER BY id ASC')
      .all();
    const weeks = this.db
      .prepare('SELECT * FROM weeks ORDER BY week_start ASC')
      .all();
    const shiftAssignments = this.db
      .prepare('SELECT * FROM shift_assignments ORDER BY week_start ASC, employee_id ASC, day_index ASC')
      .all();
    const monthlyEvents = this.db
      .prepare('SELECT * FROM monthly_events ORDER BY event_date ASC')
      .all();
    const leaveRequests = this.db
      .prepare('SELECT * FROM leave_requests ORDER BY id ASC')
      .all();
    const appMeta = this.db
      .prepare('SELECT * FROM app_meta ORDER BY key ASC')
      .all();

    return {
      app: 'Website_Xep_Lich',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        departmentGroups,
        employees,
        constraints,
        weeks,
        shiftAssignments,
        monthlyEvents,
        leaveRequests,
        appMeta
      }
    };
  }

  importFullBackup(backup) {
    if (!backup || typeof backup !== 'object' || !backup.data || typeof backup.data !== 'object') {
      throw new ValidationError('File sao lưu không hợp lệ', [
        'Thiếu cấu trúc dữ liệu backup.data'
      ]);
    }
    const {
      departmentGroups = [],
      employees = [],
      constraints = [],
      weeks = [],
      shiftAssignments = [],
      monthlyEvents = [],
      leaveRequests = [],
      appMeta = []
    } = backup.data;

    if (!Array.isArray(employees) || !Array.isArray(weeks) || !Array.isArray(shiftAssignments)) {
      throw new ValidationError('File sao lưu không hợp lệ', [
        'employees, weeks và shiftAssignments phải là danh sách hợp lệ'
      ]);
    }

    this.db.exec('PRAGMA foreign_keys = OFF;');
    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM shift_assignments;');
      this.db.exec('DELETE FROM off_day_constraints;');
      this.db.exec('DELETE FROM week_snapshots;');
      this.db.exec('DELETE FROM weeks;');
      this.db.exec('DELETE FROM employees;');
      if (Array.isArray(departmentGroups) && departmentGroups.length > 0) {
        this.db.exec('DELETE FROM department_groups;');
        const insGrp = this.db.prepare(
          `INSERT INTO department_groups
           (code, label, short_label, description, allows_dat, display_order, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        for (const g of departmentGroups) {
          insGrp.run(
            g.code,
            g.label,
            g.short_label ?? g.shortLabel ?? g.label,
            g.description || '',
            Number(g.allows_dat ?? g.allowsDat ? 1 : 0),
            Number(g.display_order ?? g.order ?? 1),
            g.updated_at || new Date().toISOString()
          );
        }
      }

      const insEmp = this.db.prepare(
        `INSERT INTO employees
         (id, full_name, short_name, display_order, department_group, can_work_day, can_work_night, can_do_dat, target_day_shifts, initial_nb_balance, annual_leave_quota, initial_leave_used, required_on_college_exam, default_full_night, fixed_off_day, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const e of employees) {
        insEmp.run(
          Number(e.id),
          e.full_name,
          e.short_name,
          Number(e.display_order ?? 100),
          e.department_group || 'NV_VAN_PHONG',
          Number(e.can_work_day ?? 1),
          Number(e.can_work_night ?? 0),
          Number(e.can_do_dat ?? 0),
          Number(e.target_day_shifts ?? 6),
          Number(e.initial_nb_balance ?? 0),
          Number(e.annual_leave_quota ?? 13),
          Number(e.initial_leave_used ?? 0),
          Number(e.required_on_college_exam ?? 0),
          Number(e.default_full_night ?? 0),
          e.fixed_off_day === null || e.fixed_off_day === undefined ? null : Number(e.fixed_off_day),
          Number(e.active ?? 1),
          e.created_at || new Date().toISOString()
        );
      }

      const insCon = this.db.prepare(
        `INSERT INTO off_day_constraints
         (id, employee_a_id, employee_b_id, rule_type, note, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const c of constraints) {
        insCon.run(
          Number(c.id),
          Number(c.employee_a_id),
          Number(c.employee_b_id),
          c.rule_type || 'NO_SAME_DAY_OFF',
          c.note || '',
          Number(c.active ?? 1),
          c.created_at || new Date().toISOString()
        );
      }

      const insWeek = this.db.prepare(
        `INSERT INTO weeks (week_start, day_labels_json, night_shift_target, notes, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const w of weeks) {
        insWeek.run(
          w.week_start,
          w.day_labels_json || '{}',
          Number(w.night_shift_target ?? 2),
          w.notes || '',
          w.updated_at || new Date().toISOString()
        );
      }

      const insShift = this.db.prepare(
        `INSERT INTO shift_assignments
         (week_start, employee_id, day_index, shift_type, status, custom_label)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const s of shiftAssignments) {
        insShift.run(
          s.week_start,
          Number(s.employee_id),
          Number(s.day_index),
          s.shift_type,
          s.status,
          s.custom_label ?? null
        );
      }

      if (Array.isArray(monthlyEvents)) {
        this.db.exec('DELETE FROM monthly_events;');
        const insEv = this.db.prepare(
          `INSERT INTO monthly_events (event_date, event_type, label, note, updated_at)
           VALUES (?, ?, ?, ?, ?)`
        );
        for (const ev of monthlyEvents) {
          insEv.run(
            ev.event_date ?? ev.eventDate,
            ev.event_type ?? ev.eventType,
            ev.label,
            ev.note || '',
            ev.updated_at || new Date().toISOString()
          );
        }
      }

      if (Array.isArray(leaveRequests)) {
        this.db.exec('DELETE FROM leave_requests;');
        const insReq = this.db.prepare(
          `INSERT INTO leave_requests
           (id, employee_id, request_date, week_start, day_index, request_type, reason, status, created_at, reviewed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const lr of leaveRequests) {
          insReq.run(
            Number(lr.id),
            Number(lr.employee_id ?? lr.employeeId),
            lr.request_date ?? lr.requestDate,
            lr.week_start ?? lr.weekStart,
            Number(lr.day_index ?? lr.dayIndex),
            lr.request_type ?? lr.requestType,
            lr.reason || '',
            lr.status || 'PENDING',
            lr.created_at || lr.createdAt || new Date().toISOString(),
            lr.reviewed_at ?? lr.reviewedAt ?? null
          );
        }
      }

      if (Array.isArray(appMeta) && appMeta.length > 0) {
        this.db.exec('DELETE FROM app_meta;');
        const insMeta = this.db.prepare(
          'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)'
        );
        for (const m of appMeta) {
          insMeta.run(m.key, String(m.value));
        }
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    } finally {
      this.db.exec('PRAGMA foreign_keys = ON;');
    }

    return {
      restored: true,
      counts: {
        departmentGroups: departmentGroups.length,
        employees: employees.length,
        constraints: constraints.length,
        weeks: weeks.length,
        shiftAssignments: shiftAssignments.length
      }
    };
  }
}
