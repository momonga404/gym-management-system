const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { db, DB_PATH } = require('./db.js');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');


// --- DATE HELPERS ---
function getLocalDateString(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDayName(d = new Date()) {
  return d.toLocaleDateString('en-US', { weekday: 'long' });
}

function calculateDiffDays(targetDateStr, baseDateStr) {
  const target = new Date(targetDateStr + 'T00:00:00');
  const base = new Date(baseDateStr + 'T00:00:00');
  const diffTime = target - base;
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

// Compute member's active subscription status
function getMemberSubscriptionStatus(memberId) {
  const todayStr = getLocalDateString();
  const sub = db.prepare(`
    SELECT * FROM subscriptions 
    WHERE member_id = ? 
    ORDER BY end_date DESC, id DESC 
    LIMIT 1
  `).get(memberId);

  if (!sub) {
    return {
      status: 'none',
      badge: 'No Plan',
      plan_name: null,
      start_date: null,
      end_date: null,
      days_left: 0,
      payment_status: null,
      sub_id: null
    };
  }

  const daysDiff = calculateDiffDays(sub.end_date, todayStr);

  if (sub.payment_status !== 'paid') {
    return {
      status: 'unpaid',
      badge: 'Unpaid',
      plan_name: sub.plan_name,
      start_date: sub.start_date,
      end_date: sub.end_date,
      days_left: daysDiff,
      payment_status: sub.payment_status,
      sub_id: Number(sub.id)
    };
  }

  if (daysDiff < 0) {
    return {
      status: 'expired',
      badge: 'Expired',
      plan_name: sub.plan_name,
      start_date: sub.start_date,
      end_date: sub.end_date,
      days_expired: Math.abs(daysDiff),
      days_left: daysDiff,
      payment_status: sub.payment_status,
      sub_id: Number(sub.id)
    };
  }

  return {
    status: daysDiff <= 7 ? 'expiring_soon' : 'active',
    badge: daysDiff <= 7 ? `Expiring (${daysDiff}d)` : 'Active',
    plan_name: sub.plan_name,
    start_date: sub.start_date,
    end_date: sub.end_date,
    days_left: daysDiff,
    payment_status: sub.payment_status,
    sub_id: Number(sub.id)
  };
}

// --- BODY PARSER HELPER ---
function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1e6) { // 1MB limit
        req.destroy();
        reject(new Error('Request entity too large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('Invalid JSON format'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-cache'
  });
  res.end(JSON.stringify(data));
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

// --- STATIC FILE SERVER ---
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, pathname) {
  let safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  if (safePath === '/' || safePath === '\\') safePath = '/index.html';
  const filePath = path.join(PUBLIC_DIR, safePath);

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });
}

// --- SERVER INSTANCE ---
const server = http.createServer(async (req, res) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost:3000'}`);
  const pathname = url.pathname;
  const method = req.method;

  try {
    // --- API ROUTES ---
    if (pathname.startsWith('/api/')) {

      // Health Check
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { status: 'ok', server_time: new Date().toISOString() });
      }

      // Dashboard Stats
      if (pathname === '/api/stats/dashboard' && method === 'GET') {
        const todayStr = getLocalDateString();
        const todayDay = getDayName();

        const totalMembers = db.prepare(`SELECT count(*) as count FROM members WHERE status = 'active'`).get().count;

        const checkinsToday = db.prepare(`
          SELECT count(*) as count FROM attendance 
          WHERE date(check_in_time) = date('now', 'localtime')
        `).get().count;

        const allMembers = db.prepare(`SELECT id, full_name, phone FROM members WHERE status = 'active'`).all();
        let activeCount = 0;
        let expiringSoon = [];
        let expiredCount = 0;

        for (const m of allMembers) {
          const subInfo = getMemberSubscriptionStatus(m.id);
          if (subInfo.status === 'active' || subInfo.status === 'expiring_soon') {
            activeCount++;
          } else if (subInfo.status === 'expired') {
            expiredCount++;
          }
          if (subInfo.status === 'expiring_soon') {
            expiringSoon.push({
              id: Number(m.id),
              full_name: m.full_name,
              phone: m.phone,
              plan_name: subInfo.plan_name,
              end_date: subInfo.end_date,
              days_left: subInfo.days_left
            });
          }
        }

        const todayClasses = db.prepare(`
          SELECT * FROM classes 
          WHERE day_of_week = ? AND active = 1 
          ORDER BY start_time ASC
        `).all(todayDay);

        return sendJson(res, 200, {
          date: todayStr,
          day: todayDay,
          total_members: Number(totalMembers),
          active_members: activeCount,
          expired_members: expiredCount,
          today_checkins: Number(checkinsToday),
          expiring_soon_count: expiringSoon.length,
          expiring_soon: expiringSoon,
          today_classes: todayClasses.map(c => ({
            ...c,
            id: Number(c.id),
            capacity: Number(c.capacity)
          }))
        });
      }

      // Quick Search Members (for receptionist check-in station)
      if (pathname === '/api/members/search' && method === 'GET') {
        const query = (url.searchParams.get('q') || '').trim();
        if (!query) {
          return sendJson(res, 200, []);
        }

        const sql = `
          SELECT id, full_name, phone, email, notes, status 
          FROM members 
          WHERE (full_name LIKE ? OR phone LIKE ?) AND status = 'active'
          ORDER BY full_name ASC 
          LIMIT 10
        `;
        const pattern = `%${query}%`;
        const members = db.prepare(sql).all(pattern, pattern);

        const enriched = members.map(m => {
          const subStatus = getMemberSubscriptionStatus(m.id);
          return {
            ...m,
            id: Number(m.id),
            subscription: subStatus
          };
        });

        return sendJson(res, 200, enriched);
      }

      // Members List (Full with filtering)
      if (pathname === '/api/members' && method === 'GET') {
        const filter = url.searchParams.get('filter') || 'all';
        const search = (url.searchParams.get('search') || '').trim();

        let sql = `SELECT * FROM members`;
        const params = [];

        if (search) {
          sql += ` WHERE (full_name LIKE ? OR phone LIKE ? OR email LIKE ?)`;
          const p = `%${search}%`;
          params.push(p, p, p);
        }
        sql += ` ORDER BY full_name ASC`;

        const members = db.prepare(sql).all(...params);
        let enriched = members.map(m => {
          const sub = getMemberSubscriptionStatus(m.id);
          return {
            ...m,
            id: Number(m.id),
            subscription: sub
          };
        });

        if (filter === 'active') {
          enriched = enriched.filter(m => m.subscription.status === 'active' || m.subscription.status === 'expiring_soon');
        } else if (filter === 'expired') {
          enriched = enriched.filter(m => m.subscription.status === 'expired');
        } else if (filter === 'expiring_soon') {
          enriched = enriched.filter(m => m.subscription.status === 'expiring_soon');
        } else if (filter === 'unpaid') {
          enriched = enriched.filter(m => m.subscription.status === 'unpaid');
        } else if (filter === 'none') {
          enriched = enriched.filter(m => m.subscription.status === 'none');
        }

        return sendJson(res, 200, enriched);
      }

      // Member Single Details (with full subscription & attendance history)
      const memberIdMatch = pathname.match(/^\/api\/members\/(\d+)$/);
      if (memberIdMatch && method === 'GET') {
        const memberId = Number(memberIdMatch[1]);
        const member = db.prepare(`SELECT * FROM members WHERE id = ?`).get(memberId);
        if (!member) return sendError(res, 404, 'Member not found');

        const subStatus = getMemberSubscriptionStatus(memberId);
        const allSubs = db.prepare(`
          SELECT * FROM subscriptions WHERE member_id = ? ORDER BY end_date DESC, id DESC
        `).all(memberId);

        const recentAttendance = db.prepare(`
          SELECT a.*, c.name as class_name 
          FROM attendance a 
          LEFT JOIN classes c ON a.class_id = c.id
          WHERE a.member_id = ? 
          ORDER BY a.check_in_time DESC 
          LIMIT 25
        `).all(memberId);

        return sendJson(res, 200, {
          ...member,
          id: Number(member.id),
          current_subscription: subStatus,
          subscriptions: allSubs.map(s => ({
            ...s,
            id: Number(s.id),
            member_id: Number(s.member_id),
            price: Number(s.price)
          })),
          attendance: recentAttendance.map(a => ({
            ...a,
            id: Number(a.id),
            member_id: Number(a.member_id)
          }))
        });
      }

      // Create Member (with optional initial subscription)
      if (pathname === '/api/members' && method === 'POST') {
        const body = await readRequestBody(req);
        if (!body.full_name || !body.phone) {
          return sendError(res, 400, 'Full name and phone number are required');
        }

        const existing = db.prepare(`SELECT id FROM members WHERE phone = ?`).get(body.phone.trim());
        if (existing) {
          return sendError(res, 400, 'A member with this phone number already exists');
        }

        const insertMember = db.prepare(`
          INSERT INTO members (full_name, phone, email, emergency_contact, notes, status)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        const result = insertMember.run(
          body.full_name.trim(),
          body.phone.trim(),
          (body.email || '').trim(),
          (body.emergency_contact || '').trim(),
          (body.notes || '').trim(),
          body.status || 'active'
        );
        const newMemberId = Number(result.lastInsertRowid);

        if (body.initial_plan && body.initial_plan.plan_name) {
          const plan = body.initial_plan;
          const startDate = plan.start_date || getLocalDateString();
          let endDate = plan.end_date;

          if (!endDate && plan.duration_months) {
            const d = new Date(startDate + 'T00:00:00');
            d.setMonth(d.getMonth() + Number(plan.duration_months));
            endDate = getLocalDateString(d);
          }

          if (endDate) {
            db.prepare(`
              INSERT INTO subscriptions (member_id, plan_name, start_date, end_date, price, payment_status, notes)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(
              newMemberId,
              plan.plan_name,
              startDate,
              endDate,
              Number(plan.price || 0),
              plan.payment_status || 'paid',
              plan.notes || ''
            );
          }
        }

        return sendJson(res, 201, { id: newMemberId, message: 'Member created successfully' });
      }

      // Update Member
      if (memberIdMatch && method === 'PUT') {
        const memberId = Number(memberIdMatch[1]);
        const body = await readRequestBody(req);

        if (!body.full_name || !body.phone) {
          return sendError(res, 400, 'Full name and phone number are required');
        }

        const dup = db.prepare(`SELECT id FROM members WHERE phone = ? AND id != ?`).get(body.phone.trim(), memberId);
        if (dup) return sendError(res, 400, 'Another member has this phone number');

        db.prepare(`
          UPDATE members 
          SET full_name = ?, phone = ?, email = ?, emergency_contact = ?, notes = ?, status = ?
          WHERE id = ?
        `).run(
          body.full_name.trim(),
          body.phone.trim(),
          (body.email || '').trim(),
          (body.emergency_contact || '').trim(),
          (body.notes || '').trim(),
          body.status || 'active',
          memberId
        );

        return sendJson(res, 200, { message: 'Member updated successfully' });
      }

      // Delete Member
      if (memberIdMatch && method === 'DELETE') {
        const memberId = Number(memberIdMatch[1]);
        db.prepare(`DELETE FROM members WHERE id = ?`).run(memberId);
        return sendJson(res, 200, { message: 'Member deleted successfully' });
      }

      // Add Subscription to Member (Renewal)
      const memberSubMatch = pathname.match(/^\/api\/members\/(\d+)\/subscriptions$/);
      if (memberSubMatch && method === 'POST') {
        const memberId = Number(memberSubMatch[1]);
        const body = await readRequestBody(req);

        if (!body.plan_name || !body.start_date || !body.end_date) {
          return sendError(res, 400, 'Plan name, start date, and end date are required');
        }

        const resSub = db.prepare(`
          INSERT INTO subscriptions (member_id, plan_name, start_date, end_date, price, payment_status, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          memberId,
          body.plan_name,
          body.start_date,
          body.end_date,
          Number(body.price || 0),
          body.payment_status || 'paid',
          body.notes || ''
        );

        return sendJson(res, 201, { id: Number(resSub.lastInsertRowid), message: 'Subscription added successfully' });
      }

      // Update Subscription (e.g. mark as paid)
      const subIdMatch = pathname.match(/^\/api\/subscriptions\/(\d+)$/);
      if (subIdMatch && method === 'PUT') {
        const subId = Number(subIdMatch[1]);
        const body = await readRequestBody(req);

        db.prepare(`
          UPDATE subscriptions 
          SET plan_name = COALESCE(?, plan_name),
              start_date = COALESCE(?, start_date),
              end_date = COALESCE(?, end_date),
              price = COALESCE(?, price),
              payment_status = COALESCE(?, payment_status),
              notes = COALESCE(?, notes)
          WHERE id = ?
        `).run(
          body.plan_name,
          body.start_date,
          body.end_date,
          body.price !== undefined ? Number(body.price) : null,
          body.payment_status,
          body.notes,
          subId
        );

        return sendJson(res, 200, { message: 'Subscription updated successfully' });
      }

      // Delete Subscription
      if (subIdMatch && method === 'DELETE') {
        const subId = Number(subIdMatch[1]);
        db.prepare(`DELETE FROM subscriptions WHERE id = ?`).run(subId);
        return sendJson(res, 200, { message: 'Subscription deleted successfully' });
      }

      // --- ATTENDANCE ROUTES ---

      // Today's Check-ins
      if (pathname === '/api/attendance/today' && method === 'GET') {
        const records = db.prepare(`
          SELECT a.id, a.member_id, a.check_in_time, a.status_at_checkin, a.notes,
                 m.full_name, m.phone, c.name as class_name
          FROM attendance a
          JOIN members m ON a.member_id = m.id
          LEFT JOIN classes c ON a.class_id = c.id
          WHERE date(a.check_in_time) = date('now', 'localtime')
          ORDER BY a.check_in_time DESC
        `).all();

        return sendJson(res, 200, records.map(r => ({
          ...r,
          id: Number(r.id),
          member_id: Number(r.member_id)
        })));
      }

      // Record Check-in
      if (pathname === '/api/attendance' && method === 'POST') {
        const body = await readRequestBody(req);
        if (!body.member_id) return sendError(res, 400, 'member_id is required');

        const memberId = Number(body.member_id);
        const member = db.prepare(`SELECT * FROM members WHERE id = ?`).get(memberId);
        if (!member) return sendError(res, 404, 'Member not found');

        const sub = getMemberSubscriptionStatus(memberId);

        const existingToday = db.prepare(`
          SELECT id, check_in_time FROM attendance 
          WHERE member_id = ? AND date(check_in_time) = date('now', 'localtime')
          ORDER BY check_in_time DESC LIMIT 1
        `).get(memberId);

        let statusAtCheckin = 'valid';

        if (sub.status === 'none') {
          if (!body.override) {
            return sendJson(res, 422, {
              status: 'blocked',
              reason: 'no_plan',
              message: `${member.full_name} has no active subscription. Override required.`,
              sub
            });
          }
          statusAtCheckin = 'no_plan_override';
        } else if (sub.status === 'expired') {
          if (!body.override) {
            return sendJson(res, 422, {
              status: 'blocked',
              reason: 'expired',
              message: `${member.full_name}'s subscription expired ${sub.days_expired} day(s) ago (${sub.end_date}). Override required.`,
              sub
            });
          }
          statusAtCheckin = 'expired_override';
        } else if (sub.status === 'unpaid') {
          if (!body.override) {
            return sendJson(res, 422, {
              status: 'blocked',
              reason: 'unpaid',
              message: `${member.full_name}'s membership is unpaid. Override required.`,
              sub
            });
          }
          statusAtCheckin = 'unpaid_override';
        }

        const classId = body.class_id ? Number(body.class_id) : null;
        const insertRes = db.prepare(`
          INSERT INTO attendance (member_id, class_id, status_at_checkin, notes)
          VALUES (?, ?, ?, ?)
        `).run(memberId, classId, statusAtCheckin, body.notes || '');

        return sendJson(res, 201, {
          id: Number(insertRes.lastInsertRowid),
          member_name: member.full_name,
          status_at_checkin: statusAtCheckin,
          already_checked_in_today: Boolean(existingToday),
          previous_checkin_time: existingToday ? existingToday.check_in_time : null,
          message: `${member.full_name} checked in successfully!`
        });
      }

      // Undo Check-in
      const attendanceIdMatch = pathname.match(/^\/api\/attendance\/(\d+)$/);
      if (attendanceIdMatch && method === 'DELETE') {
        const attId = Number(attendanceIdMatch[1]);
        db.prepare(`DELETE FROM attendance WHERE id = ?`).run(attId);
        return sendJson(res, 200, { message: 'Attendance record removed' });
      }

      // --- CLASS TIMETABLE ROUTES ---

      // List Classes
      if (pathname === '/api/classes' && method === 'GET') {
        const dayFilter = url.searchParams.get('day');
        let sql = `SELECT * FROM classes WHERE active = 1`;
        const params = [];

        if (dayFilter) {
          sql += ` AND day_of_week = ?`;
          params.push(dayFilter);
        }

        sql += ` ORDER BY CASE day_of_week
          WHEN 'Monday' THEN 1
          WHEN 'Tuesday' THEN 2
          WHEN 'Wednesday' THEN 3
          WHEN 'Thursday' THEN 4
          WHEN 'Friday' THEN 5
          WHEN 'Saturday' THEN 6
          WHEN 'Sunday' THEN 7
        END, start_time ASC`;

        const classes = db.prepare(sql).all(...params);
        return sendJson(res, 200, classes.map(c => ({
          ...c,
          id: Number(c.id),
          capacity: Number(c.capacity)
        })));
      }

      // Create Class
      if (pathname === '/api/classes' && method === 'POST') {
        const body = await readRequestBody(req);
        if (!body.name || !body.instructor || !body.day_of_week || !body.start_time || !body.end_time) {
          return sendError(res, 400, 'Class name, instructor, day, start and end times are required');
        }

        const resClass = db.prepare(`
          INSERT INTO classes (name, instructor, day_of_week, start_time, end_time, room, capacity, active)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          body.name.trim(),
          body.instructor.trim(),
          body.day_of_week,
          body.start_time,
          body.end_time,
          (body.room || '').trim(),
          Number(body.capacity || 20),
          1
        );

        return sendJson(res, 201, { id: Number(resClass.lastInsertRowid), message: 'Class added successfully' });
      }

      // Update Class
      const classIdMatch = pathname.match(/^\/api\/classes\/(\d+)$/);
      if (classIdMatch && method === 'PUT') {
        const classId = Number(classIdMatch[1]);
        const body = await readRequestBody(req);

        db.prepare(`
          UPDATE classes 
          SET name = COALESCE(?, name),
              instructor = COALESCE(?, instructor),
              day_of_week = COALESCE(?, day_of_week),
              start_time = COALESCE(?, start_time),
              end_time = COALESCE(?, end_time),
              room = COALESCE(?, room),
              capacity = COALESCE(?, capacity),
              active = COALESCE(?, active)
          WHERE id = ?
        `).run(
          body.name,
          body.instructor,
          body.day_of_week,
          body.start_time,
          body.end_time,
          body.room,
          body.capacity !== undefined ? Number(body.capacity) : null,
          body.active !== undefined ? Number(body.active) : null,
          classId
        );

        return sendJson(res, 200, { message: 'Class updated successfully' });
      }

      // Delete Class
      if (classIdMatch && method === 'DELETE') {
        const classId = Number(classIdMatch[1]);
        db.prepare(`DELETE FROM classes WHERE id = ?`).run(classId);
        return sendJson(res, 200, { message: 'Class deleted successfully' });
      }

      return sendError(res, 404, 'API endpoint not found');
    }

    // --- STATIC FILES ---
    if (method === 'GET' || method === 'HEAD') {
      return serveStatic(req, res, pathname);
    }

    res.writeHead(405, { 'Content-Type': 'text/plain' });
    res.end('Method Not Allowed');

  } catch (err) {
    console.error('Server error:', err);
    sendError(res, 500, err.message || 'Internal Server Error');
  }
});

server.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`  GYM MANAGEMENT SYSTEM (Local Front-Desk Station)  `);
  console.log(`  Server running at: http://localhost:${PORT}        `);
  console.log(`  Database connected: ${DB_PATH}                    `);
  console.log(`====================================================`);
});
