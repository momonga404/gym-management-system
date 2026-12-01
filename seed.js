const { db, DB_PATH } = require('./db.js');

console.log('Seeding database at:', DB_PATH);

// Helper for dates relative to today
function offsetDateString(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const today = offsetDateString(0);

// Clear existing tables
db.exec(`
  DELETE FROM attendance;
  DELETE FROM subscriptions;
  DELETE FROM classes;
  DELETE FROM members;
  DELETE FROM settings;
`);

// Insert Members
const members = [
  { full_name: 'Marcus Vance', phone: '+254 700123401', email: 'marcus.v@example.com', emergency_contact: '+254 711123401 (Sarah - Wife)', notes: 'Loves morning workouts' },
  { full_name: 'Elena Rostova', phone: '+254 700123402', email: 'elena.r@example.com', emergency_contact: '+254 711123402 (Alex - Brother)', notes: 'Recovering from knee sprain' },
  { full_name: 'David Chen', phone: '+254 700123403', email: 'david.c@example.com', emergency_contact: '+254 711123403 (Mei - Mother)', notes: 'Powerlifter' },
  { full_name: 'Sarah Jenkins', phone: '+254 700123404', email: 'sarah.j@example.com', emergency_contact: '+254 711123404 (Tom - Husband)', notes: 'Yoga enthusiast' },
  { full_name: 'Tariq Al-Mansoor', phone: '+254 700123405', email: 'tariq.m@example.com', emergency_contact: '+254 711123405 (Zaid - Friend)', notes: 'Boxing program' },
  { full_name: 'Chloe Bennett', phone: '+254 700123406', email: 'chloe.b@example.com', emergency_contact: '+254 711123406 (Linda - Mom)', notes: 'Student discount applied' },
  { full_name: 'James Walker', phone: '+254 700123407', email: 'james.w@example.com', emergency_contact: '+254 711123407 (Emma - Partner)', notes: 'Works nearby, lunch session' },
  { full_name: 'Fatima Zahra', phone: '+254 700123408', email: 'fatima.z@example.com', emergency_contact: '+254 711123408 (Kareem - Brother)', notes: 'Prefers evening spin classes' },
  { full_name: 'Lucas Silva', phone: '+254 700123409', email: 'lucas.s@example.com', emergency_contact: '+254 711123409 (Ana - Sister)', notes: 'Trial visit last month' },
  { full_name: 'Nadia Petrova', phone: '+254 700123410', email: 'nadia.p@example.com', emergency_contact: '+254 711123410 (Dmitri - Father)', notes: 'Interested in PT packages' },
];

const insertMemberStmt = db.prepare(`
  INSERT INTO members (full_name, phone, email, emergency_contact, notes, status)
  VALUES (?, ?, ?, ?, ?, 'active')
`);

const memberIds = [];
for (const m of members) {
  const res = insertMemberStmt.run(m.full_name, m.phone, m.email, m.emergency_contact, m.notes);
  memberIds.push(Number(res.lastInsertRowid));
}

// Subscriptions
const insertSubStmt = db.prepare(`
  INSERT INTO subscriptions (member_id, plan_name, start_date, end_date, price, payment_status, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

// 1. Marcus: Active Monthly (ends in 25 days)
insertSubStmt.run(memberIds[0], 'Monthly All-Access', offsetDateString(-5), offsetDateString(25), 65.00, 'paid', 'Auto-renewed');

// 2. Elena: Active Annual (ends in 180 days)
insertSubStmt.run(memberIds[1], 'Annual Premium Pass', offsetDateString(-60), offsetDateString(180), 600.00, 'paid', 'Paid in full via cash');

// 3. David: Expiring Soon (ends in 3 days)
insertSubStmt.run(memberIds[2], 'Monthly Gym Only', offsetDateString(-27), offsetDateString(3), 50.00, 'paid', 'Remind to renew at check-in');

// 4. Sarah: Expiring Soon (ends in 5 days)
insertSubStmt.run(memberIds[3], 'Yoga & Studio Pass', offsetDateString(-25), offsetDateString(5), 75.00, 'paid', 'Interested in upgrading to annual');

// 5. Tariq: Expired 12 days ago
insertSubStmt.run(memberIds[4], 'Monthly All-Access', offsetDateString(-42), offsetDateString(-12), 65.00, 'paid', 'Card expired');

// 6. Chloe: Expired 35 days ago
insertSubStmt.run(memberIds[5], 'Student 3-Month Pass', offsetDateString(-125), offsetDateString(-35), 130.00, 'paid', 'Semester break');

// 7. James: Unpaid subscription (payment pending)
insertSubStmt.run(memberIds[6], 'Monthly All-Access', offsetDateString(-2), offsetDateString(28), 65.00, 'unpaid', 'Forgot wallet, promised payment today');

// 8. Fatima: Active 6-Month Pass (ends in 90 days)
insertSubStmt.run(memberIds[7], '6-Month Unlimited', offsetDateString(-90), offsetDateString(90), 320.00, 'paid', 'Promo discount');

// Keep seeded paid plans fully settled in the payment ledger.
db.prepare(`UPDATE subscriptions SET amount_paid = price WHERE payment_status = 'paid'`).run();

// (Lucas #9 and Nadia #10 have no subscriptions yet, for testing no-plan flow)

// Insert Weekly Classes
const classes = [
  { name: 'Sunrise Yoga', instructor: 'Maya Lin', day: 'Monday', start: '07:00', end: '08:00', room: 'Studio A', cap: 20 },
  { name: 'HIIT Cardio Blast', instructor: 'Coach Rex', day: 'Monday', start: '18:00', end: '19:00', room: 'Main Turf', cap: 25 },
  { name: 'Spin & RPM', instructor: 'Sara K.', day: 'Tuesday', start: '08:00', end: '09:00', room: 'Spin Room', cap: 18 },
  { name: 'Power Core & Abs', instructor: 'Coach Rex', day: 'Tuesday', start: '18:30', end: '19:15', room: 'Studio B', cap: 20 },
  { name: 'Vinyasa Flow', instructor: 'Maya Lin', day: 'Wednesday', start: '09:00', end: '10:00', room: 'Studio A', cap: 20 },
  { name: 'Cross-Training Circuit', instructor: 'Dave Miller', day: 'Wednesday', start: '17:30', end: '18:30', room: 'Main Turf', cap: 25 },
  { name: 'Boxing Conditioning', instructor: 'Coach Rex', day: 'Thursday', start: '18:00', end: '19:00', room: 'Combat Zone', cap: 16 },
  { name: 'Full Body Sculpt', instructor: 'Maya Lin', day: 'Friday', start: '08:30', end: '09:30', room: 'Studio A', cap: 22 },
  { name: 'Friday Night Spin Party', instructor: 'Sara K.', day: 'Friday', start: '17:30', end: '18:30', room: 'Spin Room', cap: 20 },
  { name: 'Weekend Bootcamp', instructor: 'Dave Miller', day: 'Saturday', start: '09:00', end: '10:15', room: 'Main Turf', cap: 30 },
  { name: 'Recovery Stretch & Mobility', instructor: 'Maya Lin', day: 'Sunday', start: '10:00', end: '11:00', room: 'Studio A', cap: 20 },
];

const insertClassStmt = db.prepare(`
  INSERT INTO classes (name, instructor, day_of_week, start_time, end_time, room, capacity, active)
  VALUES (?, ?, ?, ?, ?, ?, ?, 1)
`);

const classIds = [];
for (const c of classes) {
  const res = insertClassStmt.run(c.name, c.instructor, c.day, c.start, c.end, c.room, c.cap);
  classIds.push(Number(res.lastInsertRowid));
}

// Attendance records for today
const insertAttStmt = db.prepare(`
  INSERT INTO attendance (member_id, class_id, status_at_checkin, notes, check_in_time)
  VALUES (?, ?, ?, ?, datetime('now', 'localtime', ?))
`);

insertAttStmt.run(memberIds[0], null, 'valid', 'Morning open gym', '-3 hours');
insertAttStmt.run(memberIds[1], classIds[0], 'valid', 'Attended morning class', '-2 hours');
insertAttStmt.run(memberIds[7], null, 'valid', 'Gym check-in', '-45 minutes');

console.log('Database successfully seeded!');
console.log(`- ${members.length} Members`);
console.log(`- Subscriptions: 3 Active, 2 Expiring Soon, 2 Expired, 1 Unpaid, 2 No Plan`);
console.log(`- ${classes.length} Weekly Classes`);
console.log(`- 3 Attendance Check-ins for Today`);
