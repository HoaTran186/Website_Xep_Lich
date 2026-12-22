import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function createDatabase(dbPath = ':memory:') {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 100,
      department_group TEXT NOT NULL DEFAULT 'NV_VAN_PHONG' CHECK (department_group IN ('GV_DAT', 'GV_SAN', 'NV_VAN_PHONG', 'NV_HO_TRO')),
      can_work_day INTEGER NOT NULL DEFAULT 1 CHECK (can_work_day IN (0, 1)),
      can_work_night INTEGER NOT NULL DEFAULT 0 CHECK (can_work_night IN (0, 1)),
      can_do_dat INTEGER NOT NULL DEFAULT 0 CHECK (can_do_dat IN (0, 1)),
      target_day_shifts INTEGER NOT NULL DEFAULT 6 CHECK (target_day_shifts BETWEEN 0 AND 7),
      initial_nb_balance INTEGER NOT NULL DEFAULT 0,
      annual_leave_quota INTEGER NOT NULL DEFAULT 13 CHECK (annual_leave_quota BETWEEN 0 AND 60),
      initial_leave_used INTEGER NOT NULL DEFAULT 0 CHECK (initial_leave_used BETWEEN 0 AND 60),
      required_on_college_exam INTEGER NOT NULL DEFAULT 0 CHECK (required_on_college_exam IN (0, 1)),
      default_full_night INTEGER NOT NULL DEFAULT 0 CHECK (default_full_night IN (0, 1)),
      fixed_off_day INTEGER DEFAULT NULL CHECK (fixed_off_day IS NULL OR (fixed_off_day BETWEEN 0 AND 6)),
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weeks (
      week_start TEXT PRIMARY KEY,
      day_labels_json TEXT NOT NULL DEFAULT '{}',
      night_shift_target INTEGER NOT NULL DEFAULT 2 CHECK (night_shift_target BETWEEN 0 AND 20),
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shift_assignments (
      week_start TEXT NOT NULL,
      employee_id INTEGER NOT NULL,
      day_index INTEGER NOT NULL CHECK (day_index BETWEEN 0 AND 6),
      shift_type TEXT NOT NULL CHECK (shift_type IN ('DAY', 'NIGHT')),
      status TEXT NOT NULL CHECK (status IN ('WORK', 'DAT', 'OFF', 'NB', 'LEAVE', 'NIGHT')),
      custom_label TEXT,
      PRIMARY KEY (week_start, employee_id, day_index, shift_type),
      FOREIGN KEY (week_start) REFERENCES weeks(week_start) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS off_day_constraints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_a_id INTEGER NOT NULL,
      employee_b_id INTEGER NOT NULL,
      rule_type TEXT NOT NULL DEFAULT 'NO_SAME_DAY_OFF' CHECK (rule_type IN ('NO_SAME_DAY_OFF')),
      note TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL,
      CHECK (employee_a_id < employee_b_id),
      UNIQUE (employee_a_id, employee_b_id, rule_type),
      FOREIGN KEY (employee_a_id) REFERENCES employees(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_b_id) REFERENCES employees(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS department_groups (
      code TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      short_label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      allows_dat INTEGER NOT NULL DEFAULT 0 CHECK (allows_dat IN (0, 1)),
      display_order INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS week_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_start TEXT NOT NULL,
      action_label TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_snapshots_week_id
      ON week_snapshots (week_start, id DESC);

    CREATE TABLE IF NOT EXISTS monthly_events (
      event_date TEXT PRIMARY KEY,
      event_type TEXT NOT NULL CHECK (event_type IN ('FULL', 'COLLEGE', 'KTM')),
      label TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      request_date TEXT NOT NULL,
      start_date TEXT NOT NULL DEFAULT '',
      end_date TEXT NOT NULL DEFAULT '',
      total_days INTEGER NOT NULL DEFAULT 1,
      week_start TEXT NOT NULL,
      day_index INTEGER NOT NULL CHECK (day_index BETWEEN 0 AND 6),
      request_type TEXT NOT NULL CHECK (request_type IN ('LEAVE', 'OFF', 'NB')),
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      reviewed_at TEXT DEFAULT NULL,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_leave_requests_week
      ON leave_requests (week_start, status);

    CREATE TABLE IF NOT EXISTS leave_request_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT 'ADMIN',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (request_id) REFERENCES leave_requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_leave_request_logs_req
      ON leave_request_logs (request_id, id DESC);

    CREATE INDEX IF NOT EXISTS idx_assignments_week_type
      ON shift_assignments (week_start, shift_type);
    CREATE INDEX IF NOT EXISTS idx_assignments_emp_week
      ON shift_assignments (employee_id, week_start);
  `);

  // Safe idempotent migration for existing leave_requests without CANCELLED status or multi-day columns
  const lrMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'leave_requests'")
    .get();
  if (lrMeta?.sql && !lrMeta.sql.includes("'CANCELLED'")) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE leave_requests_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL,
        request_date TEXT NOT NULL,
        start_date TEXT NOT NULL DEFAULT '',
        end_date TEXT NOT NULL DEFAULT '',
        total_days INTEGER NOT NULL DEFAULT 1,
        week_start TEXT NOT NULL,
        day_index INTEGER NOT NULL CHECK (day_index BETWEEN 0 AND 6),
        request_type TEXT NOT NULL CHECK (request_type IN ('LEAVE', 'OFF', 'NB')),
        reason TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
        admin_note TEXT NOT NULL DEFAULT '',
        reviewed_by TEXT DEFAULT NULL,
        created_at TEXT NOT NULL,
        reviewed_at TEXT DEFAULT NULL,
        FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
      );
      INSERT INTO leave_requests_v2
        (id, employee_id, request_date, start_date, end_date, total_days, week_start, day_index, request_type, reason, status, admin_note, reviewed_by, created_at, reviewed_at)
      SELECT
        id, employee_id, request_date, request_date, request_date, 1, week_start, day_index, request_type, reason, status, '', NULL, created_at, reviewed_at
      FROM leave_requests;
      DROP TABLE leave_requests;
      ALTER TABLE leave_requests_v2 RENAME TO leave_requests;
      CREATE INDEX IF NOT EXISTS idx_leave_requests_week ON leave_requests (week_start, status);
      PRAGMA foreign_keys = ON;
    `);
  }

  const lrCols = new Set(
    db
      .prepare('PRAGMA table_info(leave_requests)')
      .all()
      .map((c) => c.name)
  );
  if (!lrCols.has('prev_cells_json')) {
    db.exec("ALTER TABLE leave_requests ADD COLUMN prev_cells_json TEXT DEFAULT NULL;");
  }

  // Safe idempotent migrations for existing SQLite databases
  const empCols = new Set(
    db
      .prepare('PRAGMA table_info(employees)')
      .all()
      .map((c) => c.name)
  );
  if (!empCols.has('annual_leave_quota')) {
    db.exec('ALTER TABLE employees ADD COLUMN annual_leave_quota INTEGER NOT NULL DEFAULT 13;');
  }
  if (!empCols.has('initial_leave_used')) {
    db.exec('ALTER TABLE employees ADD COLUMN initial_leave_used INTEGER NOT NULL DEFAULT 0;');
  }
  if (!empCols.has('department_group')) {
    db.exec("ALTER TABLE employees ADD COLUMN department_group TEXT NOT NULL DEFAULT 'NV_VAN_PHONG';");
  }
  if (!empCols.has('required_on_college_exam')) {
    db.exec('ALTER TABLE employees ADD COLUMN required_on_college_exam INTEGER NOT NULL DEFAULT 0;');
  }
  if (!empCols.has('default_full_night')) {
    db.exec('ALTER TABLE employees ADD COLUMN default_full_night INTEGER NOT NULL DEFAULT 0;');
  }
  if (!empCols.has('fixed_off_day')) {
    db.exec('ALTER TABLE employees ADD COLUMN fixed_off_day INTEGER DEFAULT NULL;');
  }

  return db;
}
