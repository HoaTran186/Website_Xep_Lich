export const SAMPLE_WEEK_START = '2026-12-07';

export const DEPARTMENT_GROUPS = [
  {
    code: 'GV_DAT',
    label: 'GV chạy DAT',
    shortLabel: 'GV chạy DAT',
    description: 'Giáo viên chạy DAT (có lựa chọn DAT)',
    allowsDat: true,
    order: 1
  },
  {
    code: 'GV_SAN',
    label: 'GV trong sân',
    shortLabel: 'GV trong sân',
    description: 'Giáo viên trong sân (có thể chạy DAT)',
    allowsDat: true,
    order: 2
  },
  {
    code: 'NV_VAN_PHONG',
    label: 'NV văn phòng',
    shortLabel: 'NV văn phòng',
    description: 'Nhân viên văn phòng (không chọn DAT)',
    allowsDat: false,
    order: 3
  },
  {
    code: 'NV_HO_TRO',
    label: 'Nhóm văn phòng tách riêng (Chi – Diệp/Thúy)',
    shortLabel: 'Nhóm Chi – Diệp/Thúy',
    description: 'Tương tự lựa chọn văn phòng (không DAT), tách khu vực riêng để dễ lập ràng buộc',
    allowsDat: false,
    order: 4
  }
];

export const VALID_DEPARTMENT_GROUPS = new Set(DEPARTMENT_GROUPS.map((g) => g.code));

/**
 * Sample roster faithfully matching the user's attached "LỊCH TRỰC TUẦN" (7/12 - 13/12),
 * partitioned into 4 department groups:
 *   1. GV_DAT (1..8): Nghĩa -> T Anh 97 (canDoDat = true)
 *   2. GV_SAN (9..15): Tú -> Quý (canDoDat = true)
 *   3. NV_VAN_PHONG (16..28): Lâm -> Tuấn Duy (canDoDat = false)
 *   4. NV_HO_TRO (29..33): Chi -> Diệp/Thúy (canDoDat = false)
 */
export const SEED_EMPLOYEES = [
  // Group 1: GV chạy DAT (1..8)
  { fullName: 'Nghĩa', shortName: 'Nghĩa', displayOrder: 1, departmentGroup: 'GV_DAT', canWorkNight: true, canDoDat: true, requiredOnCollegeExam: true, targetDayShifts: 3, initialNbBalance: 0, dayPattern: ['OFF', 'WORK', 'WORK', 'OFF', 'OFF', 'WORK', 'OFF'], nightDays: [0, 4, 5, 6] },
  { fullName: 'Đồng', shortName: 'Đồng', displayOrder: 2, departmentGroup: 'GV_DAT', canWorkNight: true, defaultFullNight: true, canDoDat: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK'], nightDays: [0, 1, 2, 3, 4, 5, 6] },
  { fullName: 'Lập', shortName: 'Lập', displayOrder: 3, departmentGroup: 'GV_DAT', canWorkNight: true, canDoDat: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['DAT', 'DAT', 'DAT', 'DAT', 'DAT', 'OFF', 'DAT'], nightDays: [1, 2, 3] },
  { fullName: 'Phương', shortName: 'Phương', displayOrder: 4, departmentGroup: 'GV_DAT', canWorkNight: true, canDoDat: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['DAT', 'WORK', 'DAT', 'WORK', 'DAT', 'DAT', 'DAT'], nightDays: [] },
  { fullName: 'Minh', shortName: 'Minh', displayOrder: 5, departmentGroup: 'GV_DAT', canWorkNight: true, canDoDat: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['OFF', 'WORK', 'DAT', 'WORK', 'DAT', 'WORK', 'DAT'], nightDays: [] },
  { fullName: 'Thiên Hòa', shortName: 'Hòa', displayOrder: 6, departmentGroup: 'GV_DAT', canWorkNight: true, canDoDat: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['OFF', 'WORK', 'WORK', 'DAT', 'DAT', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Đạt', shortName: 'Đạt', displayOrder: 7, departmentGroup: 'GV_DAT', canWorkNight: true, canDoDat: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'DAT', 'DAT', 'DAT', 'DAT', 'DAT', 'DAT'], nightDays: [] },
  { fullName: 'T Anh 97', shortName: 'T Anh', displayOrder: 8, departmentGroup: 'GV_DAT', canWorkNight: true, canDoDat: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['OFF', 'WORK', 'DAT', 'DAT', 'DAT', 'WORK', 'DAT'], nightDays: [] },

  // Group 2: GV trong sân (có thể chạy DAT) (9..15) — bắt buộc trực Sát hạch Cao Đẳng
  { fullName: 'Tú', shortName: 'Tú', displayOrder: 9, departmentGroup: 'GV_SAN', canWorkNight: true, canDoDat: true, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 1, dayPattern: ['DAT', 'WORK', 'OFF', 'NB', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Thức', shortName: 'Thức', displayOrder: 10, departmentGroup: 'GV_SAN', canWorkNight: true, canDoDat: true, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['DAT', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Lộc', shortName: 'Lộc', displayOrder: 11, departmentGroup: 'GV_SAN', canWorkNight: true, canDoDat: true, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'OFF', 'OFF', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Thanh Duy', shortName: 'Thanh Duy', displayOrder: 12, departmentGroup: 'GV_SAN', canWorkNight: true, canDoDat: true, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Kiệt', shortName: 'Kiệt', displayOrder: 13, departmentGroup: 'GV_SAN', canWorkNight: true, canDoDat: true, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Hoàng Duy', shortName: 'Hoàng Duy', displayOrder: 14, departmentGroup: 'GV_SAN', canWorkNight: true, canDoDat: true, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Quý', shortName: 'Quý', displayOrder: 15, departmentGroup: 'GV_SAN', canWorkNight: true, canDoDat: true, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK'], nightDays: [] },

  // Group 3: NV văn phòng (16..28) — không có mục chọn DAT
  // CNTT (Thanh Sơn, Trọng Duy, Hữu Hòa, Trúc) & Cantin (Mỹ, Uyên) bắt buộc làm full ngày Sát hạch Cao Đẳng
  { fullName: 'Lâm', shortName: 'Lâm', displayOrder: 16, departmentGroup: 'NV_VAN_PHONG', canWorkNight: true, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'OFF'], nightDays: [] },
  { fullName: 'Thanh Sơn', shortName: 'Sơn', displayOrder: 17, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Trọng Duy', shortName: 'Trọng Duy', displayOrder: 18, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Mỹ', shortName: 'Mỹ', displayOrder: 19, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Vân', shortName: 'Vân', displayOrder: 20, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, fixedOffDay: 6, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'OFF'], nightDays: [] },
  { fullName: 'Uyên', shortName: 'Uyên', displayOrder: 21, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Thư', shortName: 'Thư', displayOrder: 22, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Thuận', shortName: 'Thuận', displayOrder: 23, departmentGroup: 'NV_VAN_PHONG', canWorkNight: true, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Hữu Hòa', shortName: 'Hữu Hòa', displayOrder: 24, departmentGroup: 'NV_VAN_PHONG', canWorkNight: true, canDoDat: false, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'OFF'], nightDays: [] },
  { fullName: 'Châu', shortName: 'Châu', displayOrder: 25, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Trúc', shortName: 'Trúc', displayOrder: 26, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, requiredOnCollegeExam: true, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'OFF'], nightDays: [] },
  { fullName: 'Kiều Anh', shortName: 'Kiều Anh', displayOrder: 27, departmentGroup: 'NV_VAN_PHONG', canWorkNight: false, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Tuấn Duy', shortName: 'Tuấn Duy', displayOrder: 28, departmentGroup: 'NV_VAN_PHONG', canWorkNight: true, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK'], nightDays: [] },

  // Group 4: Nhóm văn phòng tách riêng (29..33) — không có mục chọn DAT
  { fullName: 'Chi', shortName: 'Chi', displayOrder: 29, departmentGroup: 'NV_HO_TRO', canWorkNight: false, canDoDat: false, targetDayShifts: 6, initialNbBalance: 1, dayPattern: ['WORK', 'WORK', 'NB', 'WORK', 'WORK', 'WORK', 'OFF'], nightDays: [] },
  { fullName: 'Quyên', shortName: 'Quyên', displayOrder: 30, departmentGroup: 'NV_HO_TRO', canWorkNight: false, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['LEAVE', 'LEAVE', 'LEAVE', 'WORK', 'WORK', 'WORK', 'OFF'], nightDays: [] },
  { fullName: 'Giang', shortName: 'Giang', displayOrder: 31, departmentGroup: 'NV_HO_TRO', canWorkNight: false, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Ngân', shortName: 'Ngân', displayOrder: 32, departmentGroup: 'NV_HO_TRO', canWorkNight: false, canDoDat: false, targetDayShifts: 6, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'WORK', 'WORK', 'OFF', 'WORK', 'WORK'], nightDays: [] },
  { fullName: 'Diệp/Thúy', shortName: 'Diệp/ Thúy', displayOrder: 33, departmentGroup: 'NV_HO_TRO', canWorkNight: false, canDoDat: false, targetDayShifts: 3, initialNbBalance: 0, dayPattern: ['WORK', 'WORK', 'OFF', 'OFF', 'OFF', 'WORK', 'OFF'], customLabels: { 0: 'Diệp' }, nightDays: [] }
];

export const DEFAULT_OFF_DAY_CONSTRAINTS = [
  { nameA: 'Mỹ', nameB: 'Châu', note: 'Mỹ và Châu không được nghỉ chung 1 ngày' },
  { nameA: 'Trọng Duy', nameB: 'Hữu Hòa', note: 'Trọng Duy và Hữu Hòa không được nghỉ chung 1 ngày' },
  { nameA: 'Thanh Sơn', nameB: 'Trọng Duy', note: 'Thanh Sơn và Trọng Duy không được nghỉ chung 1 ngày' }
];

export function ensureDefaultConstraints(db) {
  const flag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'default_constraints_seeded_v1'")
    .get();
  if (flag) {
    return false;
  }

  const hasThanhSon = db
    .prepare("SELECT id FROM employees WHERE full_name = 'Thanh Sơn'")
    .get();
  if (!hasThanhSon) {
    db.prepare("UPDATE employees SET full_name = 'Thanh Sơn' WHERE full_name = 'Sơn'").run();
  }

  const findEmp = db.prepare(
    'SELECT id FROM employees WHERE lower(full_name) = lower(?) OR lower(short_name) = lower(?) LIMIT 1'
  );
  const insertConstraint = db.prepare(
    `INSERT OR IGNORE INTO off_day_constraints
     (employee_a_id, employee_b_id, rule_type, note, active, created_at)
     VALUES (?, ?, 'NO_SAME_DAY_OFF', ?, 1, ?)`
  );

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    for (const pair of DEFAULT_OFF_DAY_CONSTRAINTS) {
      const a = findEmp.get(pair.nameA, pair.nameA);
      const b = findEmp.get(pair.nameB, pair.nameB);
      if (a && b && Number(a.id) !== Number(b.id)) {
        const minId = Math.min(Number(a.id), Number(b.id));
        const maxId = Math.max(Number(a.id), Number(b.id));
        insertConstraint.run(minId, maxId, pair.note, now);
      }
    }
    db.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('default_constraints_seeded_v1', '1')"
    ).run();
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function ensureEmployeeGroupsMigrated(db) {
  const flag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'employee_groups_migrated_v1'")
    .get();
  if (flag) {
    return false;
  }

  const updateStmt = db.prepare(
    `UPDATE employees
     SET department_group = ?, can_do_dat = ?
     WHERE lower(full_name) = lower(?) OR lower(short_name) = lower(?)`
  );

  db.exec('BEGIN');
  try {
    for (const emp of SEED_EMPLOYEES) {
      updateStmt.run(
        emp.departmentGroup,
        emp.canDoDat ? 1 : 0,
        emp.fullName,
        emp.shortName
      );
    }
    db.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('employee_groups_migrated_v1', '1')"
    ).run();
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export const DEFAULT_COLLEGE_EXAM_NAMES = [
  'Nghĩa',
  'Thanh Sơn',
  'Hữu Hòa',
  'Trọng Duy',
  'Trúc',
  'Mỹ',
  'Uyên'
];

export function ensureCollegeExamFlagsMigrated(db) {
  const flag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'college_exam_flags_v2'")
    .get();
  if (flag) {
    return false;
  }

  db.exec('BEGIN');
  try {
    // Group 2 (GV_SAN) is always required for Sát hạch Cao Đẳng
    db.prepare(
      "UPDATE employees SET required_on_college_exam = 1 WHERE department_group = 'GV_SAN'"
    ).run();

    // Nghĩa + CNTT (Thanh Sơn / Sơn, Hữu Hòa, Trọng Duy, Trúc) + Cantin (Mỹ, Uyên)
    const updateByName = db.prepare(
      'UPDATE employees SET required_on_college_exam = 1 WHERE lower(full_name) = lower(?) OR lower(short_name) = lower(?)'
    );
    for (const name of DEFAULT_COLLEGE_EXAM_NAMES) {
      updateByName.run(name, name);
    }

    db.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('college_exam_flags_v2', '1')"
    ).run();
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function ensureDefaultFullNightMigrated(db) {
  let changed = false;

  const flag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'default_full_night_v1'")
    .get();
  if (!flag) {
    db.exec('BEGIN');
    try {
      db.prepare(
        "UPDATE employees SET default_full_night = 1, can_work_night = 1 WHERE lower(full_name) = lower('Đồng') OR lower(short_name) = lower('Đồng')"
      ).run();
      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('default_full_night_v1', '1')"
      ).run();
      db.exec('COMMIT');
      changed = true;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // One-time backfill: any existing week saved before FR-018 with 0 night assignments
  // gets default_full_night staff (Đồng) filled 7/7 nights automatically
  const backfillFlag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'default_full_night_backfill_v1'")
    .get();
  if (!backfillFlag) {
    db.exec('BEGIN');
    try {
      const weeksWithoutNight = db
        .prepare(
          `SELECT w.week_start
           FROM weeks w
           WHERE NOT EXISTS (
             SELECT 1 FROM shift_assignments sa
             WHERE sa.week_start = w.week_start AND sa.shift_type = 'NIGHT' AND sa.status = 'NIGHT'
           )`
        )
        .all();
      const defaultNightEmps = db
        .prepare('SELECT id FROM employees WHERE active = 1 AND default_full_night = 1')
        .all();
      if (weeksWithoutNight.length > 0 && defaultNightEmps.length > 0) {
        const insertNight = db.prepare(
          `INSERT OR IGNORE INTO shift_assignments
           (week_start, employee_id, day_index, shift_type, status, custom_label)
           VALUES (?, ?, ?, 'NIGHT', 'NIGHT', NULL)`
        );
        for (const w of weeksWithoutNight) {
          for (const emp of defaultNightEmps) {
            for (let d = 0; d < 7; d++) {
              insertNight.run(w.week_start, Number(emp.id), d);
            }
          }
        }
      }
      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('default_full_night_backfill_v1', '1')"
      ).run();
      db.exec('COMMIT');
      changed = true;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  return changed;
}

export function ensureFixedOffDaysMigrated(db) {
  let changed = false;

  const flag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'fixed_off_day_van_v1'")
    .get();
  if (!flag) {
    db.exec('BEGIN');
    try {
      db.prepare(
        "UPDATE employees SET fixed_off_day = 6 WHERE lower(full_name) = lower('Vân') OR lower(short_name) = lower('Vân')"
      ).run();
      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('fixed_off_day_van_v1', '1')"
      ).run();
      db.exec('COMMIT');
      changed = true;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // One-time backfill: fill missing day cells for fixed_off_day staff (e.g. Vân Mon–Sat WORK, Sun OFF)
  // in any partially-initialized existing week without overwriting already-saved cells
  const backfillFlag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'fixed_off_day_backfill_v1'")
    .get();
  if (!backfillFlag) {
    db.exec('BEGIN');
    try {
      const weeks = db.prepare('SELECT week_start FROM weeks').all();
      const fixedOffEmps = db
        .prepare(
          'SELECT id, fixed_off_day FROM employees WHERE active = 1 AND can_work_day = 1 AND fixed_off_day IS NOT NULL'
        )
        .all();
      if (weeks.length > 0 && fixedOffEmps.length > 0) {
        const insertDay = db.prepare(
          `INSERT OR IGNORE INTO shift_assignments
           (week_start, employee_id, day_index, shift_type, status, custom_label)
           VALUES (?, ?, ?, 'DAY', ?, NULL)`
        );
        for (const w of weeks) {
          for (const emp of fixedOffEmps) {
            const offDay = Number(emp.fixed_off_day);
            for (let d = 0; d < 7; d++) {
              insertDay.run(w.week_start, Number(emp.id), d, d === offDay ? 'OFF' : 'WORK');
            }
          }
        }
      }
      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('fixed_off_day_backfill_v1', '1')"
      ).run();
      db.exec('COMMIT');
      changed = true;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  return changed;
}

export function ensureDepartmentGroupsSeeded(db) {
  const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM department_groups').get().cnt;
  if (existingCount >= DEPARTMENT_GROUPS.length) {
    return false;
  }
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO department_groups
     (code, label, short_label, description, allows_dat, display_order, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  db.exec('BEGIN');
  try {
    for (const g of DEPARTMENT_GROUPS) {
      insert.run(
        g.code,
        g.label,
        g.shortLabel,
        g.description || '',
        g.allowsDat ? 1 : 0,
        g.order,
        now
      );
    }
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function seedDatabaseIfEmpty(db) {
  ensureDepartmentGroupsSeeded(db);
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM employees').get();
  if (row.cnt > 0) {
    ensureDefaultConstraints(db);
    ensureEmployeeGroupsMigrated(db);
    ensureCollegeExamFlagsMigrated(db);
    ensureDefaultFullNightMigrated(db);
    ensureFixedOffDaysMigrated(db);
    return false;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO weeks (week_start, day_labels_json, night_shift_target, notes, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      SAMPLE_WEEK_START,
      JSON.stringify({ 1: 'SH ST', 5: 'SH ST' }),
      2,
      'Tuần mẫu khởi tạo từ biểu mẫu LỊCH TRỰC TUẦN (7/12 – 13/12). Nhân viên làm 7/7 ngày tự động tích +1 NB cho tuần sau.',
      now
    );

    const insertEmp = db.prepare(
      `INSERT INTO employees
       (full_name, short_name, display_order, department_group, can_work_day, can_work_night, can_do_dat, target_day_shifts, initial_nb_balance, annual_leave_quota, initial_leave_used, required_on_college_exam, default_full_night, fixed_off_day, active, created_at)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, 13, 0, ?, ?, ?, 1, ?)`
    );

    const insertShift = db.prepare(
      `INSERT INTO shift_assignments
       (week_start, employee_id, day_index, shift_type, status, custom_label)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const emp of SEED_EMPLOYEES) {
      const result = insertEmp.run(
        emp.fullName,
        emp.shortName,
        emp.displayOrder,
        emp.departmentGroup,
        emp.canWorkNight ? 1 : 0,
        emp.canDoDat ? 1 : 0,
        emp.targetDayShifts,
        emp.initialNbBalance,
        emp.requiredOnCollegeExam ? 1 : 0,
        emp.defaultFullNight ? 1 : 0,
        emp.fixedOffDay ?? null,
        now
      );
      const empId = Number(result.lastInsertRowid);

      for (let day = 0; day < 7; day++) {
        const status = emp.dayPattern[day] || 'OFF';
        const customLabel = emp.customLabels?.[day] ?? null;
        insertShift.run(SAMPLE_WEEK_START, empId, day, 'DAY', status, customLabel);
      }

      for (const nightDay of emp.nightDays) {
        insertShift.run(SAMPLE_WEEK_START, empId, nightDay, 'NIGHT', 'NIGHT', null);
      }
    }

    db.exec('COMMIT');
    ensureDefaultConstraints(db);
    ensureEmployeeGroupsMigrated(db);
    ensureCollegeExamFlagsMigrated(db);
    ensureDefaultFullNightMigrated(db);
    ensureFixedOffDaysMigrated(db);
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
