const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.NETLIFY
  ? '/tmp'
  : (process.env.GYMNAST_DATA_DIR || __dirname);
const DB_PATH = path.join(DATA_DIR, 'gym.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    email TEXT,
    emergency_contact TEXT,
    notes TEXT,
    status TEXT DEFAULT 'active',
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    plan_name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    price REAL NOT NULL DEFAULT 0.0,
    amount_paid REAL NOT NULL DEFAULT 0.0,
    payment_status TEXT DEFAULT 'paid', -- 'paid', 'unpaid', 'partial'
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    instructor TEXT NOT NULL,
    day_of_week TEXT NOT NULL, -- 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'
    start_time TEXT NOT NULL,  -- 'HH:MM'
    end_time TEXT NOT NULL,    -- 'HH:MM'
    room TEXT,
    capacity INTEGER DEFAULT 25,
    active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    check_in_time TEXT DEFAULT (datetime('now', 'localtime')),
    class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
    status_at_checkin TEXT NOT NULL, -- 'valid', 'expired_override', 'unpaid_override', 'no_plan_override'
    payment_due REAL NOT NULL DEFAULT 0,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL, -- 'check_in', 'renewal', 'registration', 'login', 'override'
    title TEXT NOT NULL,
    details TEXT,
    member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
    amount REAL DEFAULT 0.0,
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_members_phone ON members(phone);
  CREATE INDEX IF NOT EXISTS idx_subs_member ON subscriptions(member_id, end_date);
  CREATE INDEX IF NOT EXISTS idx_attendance_time ON attendance(check_in_time);
  CREATE INDEX IF NOT EXISTS idx_activity_time ON activity_logs(created_at);
  CREATE INDEX IF NOT EXISTS idx_activity_type ON activity_logs(event_type);
`);

// Add check-in payment fields to databases created by earlier versions.
const attendanceColumns = db.prepare(`PRAGMA table_info(attendance)`).all();
if (!attendanceColumns.some(column => column.name === 'payment_amount')) {
  db.exec(`ALTER TABLE attendance ADD COLUMN payment_amount REAL NOT NULL DEFAULT 0`);
}
if (!attendanceColumns.some(column => column.name === 'payment_status')) {
  db.exec(`ALTER TABLE attendance ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'not_charged'`);
}
if (!attendanceColumns.some(column => column.name === 'payment_due')) {
  db.exec(`ALTER TABLE attendance ADD COLUMN payment_due REAL NOT NULL DEFAULT 0`);
  db.exec(`UPDATE attendance SET payment_due = payment_amount`);
}

const subscriptionColumns = db.prepare(`PRAGMA table_info(subscriptions)`).all();
if (!subscriptionColumns.some(column => column.name === 'amount_paid')) {
  db.exec(`ALTER TABLE subscriptions ADD COLUMN amount_paid REAL NOT NULL DEFAULT 0`);
  db.exec(`UPDATE subscriptions SET amount_paid = price WHERE payment_status = 'paid'`);
}

const settingsRows = db.prepare(`SELECT key FROM settings`).all();
if (!settingsRows.some(row => row.key === 'gym_logo')) {
  db.prepare(`INSERT INTO settings (key, value, updated_at) VALUES ('gym_logo', '', datetime('now', 'localtime'))`).run();
}

module.exports = { db, DB_PATH };
