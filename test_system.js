const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const assert = require('node:assert');

console.log('>>> RUNNING COMPREHENSIVE GYM SYSTEM TEST SUITE <<<');

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: res.headers['content-type']?.includes('application/json') ? JSON.parse(body) : body
          });
        } catch (e) {
          resolve({ statusCode: res.statusCode, headers: res.headers, body });
        }
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

async function runTests() {
  // Step 1: Run seed.js
  console.log('\n1. Seeding test database...');
  require('./seed.js');
  console.log('✓ Database seeded successfully.');

  // Step 2: Start server on test port 3999
  console.log('\n2. Starting server on port 3999...');
  const serverProcess = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: '3999' },
    stdio: 'inherit'
  });

  // Give server 1 second to bind port
  await new Promise(r => setTimeout(r, 1200));

  try {
    // Test 3: Health check
    console.log('\n3. Testing GET /api/health...');
    const health = await request({ port: 3999, path: '/api/health', method: 'GET' });
    assert.strictEqual(health.statusCode, 200);
    assert.strictEqual(health.body.status, 'ok');
    console.log('✓ Health check OK:', health.body);

    // Test 4: Dashboard stats
    console.log('\n4. Testing GET /api/stats/dashboard...');
    const dash = await request({ port: 3999, path: '/api/stats/dashboard', method: 'GET' });
    assert.strictEqual(dash.statusCode, 200);
    assert.ok(dash.body.total_members >= 10);
    assert.ok(dash.body.active_members >= 1);
    console.log('✓ Dashboard stats OK:', {
      total: dash.body.total_members,
      active: dash.body.active_members,
      checkins: dash.body.today_checkins,
      expiring: dash.body.expiring_soon_count
    });

    // Test 5: Search members
    console.log('\n5. Testing GET /api/members/search?q=Marcus...');
    const search = await request({ port: 3999, path: '/api/members/search?q=Marcus', method: 'GET' });
    assert.strictEqual(search.statusCode, 200);
    assert.ok(search.body.length > 0);
    assert.strictEqual(search.body[0].full_name, 'Marcus Vance');
    assert.strictEqual(search.body[0].subscription.status, 'active');
    console.log('✓ Search returned active member Marcus Vance');

    // Test 6: Check-in active member
    console.log('\n6. Testing POST /api/attendance for active member...');
    const checkinActive = await request(
      {
        port: 3999,
        path: '/api/attendance',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      { member_id: search.body[0].id }
    );
    assert.strictEqual(checkinActive.statusCode, 201);
    assert.strictEqual(checkinActive.body.status_at_checkin, 'valid');
    console.log('✓ Active member checked in successfully:', checkinActive.body.message);

    // Test 7: Search expired member (Tariq Al-Mansoor)
    console.log('\n7. Testing check-in for expired member (expecting block without override)...');
    const searchExpired = await request({ port: 3999, path: '/api/members/search?q=Tariq', method: 'GET' });
    assert.strictEqual(searchExpired.body[0].subscription.status, 'expired');

    const blockedCheckin = await request(
      {
        port: 3999,
        path: '/api/attendance',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      { member_id: searchExpired.body[0].id, override: false }
    );
    assert.strictEqual(blockedCheckin.statusCode, 422);
    assert.strictEqual(blockedCheckin.body.status, 'blocked');
    console.log('✓ Expired member correctly BLOCKED:', blockedCheckin.body.message);

    // Test 8: Check-in expired member with override
    console.log('\n8. Testing check-in for expired member WITH override...');
    const overrideCheckin = await request(
      {
        port: 3999,
        path: '/api/attendance',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      { member_id: searchExpired.body[0].id, override: true }
    );
    assert.strictEqual(overrideCheckin.statusCode, 201);
    assert.strictEqual(overrideCheckin.body.status_at_checkin, 'expired_override');
    console.log('✓ Expired member override logged successfully');

    // Test 9: Class timetable
    console.log('\n9. Testing GET /api/classes...');
    const classes = await request({ port: 3999, path: '/api/classes', method: 'GET' });
    assert.strictEqual(classes.statusCode, 200);
    assert.ok(classes.body.length >= 10);
    console.log(`✓ Classes loaded: ${classes.body.length} scheduled classes`);

    // Test 10: Static asset serving
    console.log('\n10. Testing static asset serving (HTML, CSS, JS)...');
    const indexHtml = await request({ port: 3999, path: '/', method: 'GET' });
    assert.strictEqual(indexHtml.statusCode, 200);
    assert.ok(indexHtml.body.includes('XTREME GYM'));

    const css = await request({ port: 3999, path: '/styles.css', method: 'GET' });
    assert.strictEqual(css.statusCode, 200);
    assert.ok(css.body.includes('--bg-app'));

    const js = await request({ port: 3999, path: '/app.js', method: 'GET' });
    assert.strictEqual(js.statusCode, 200);
    assert.ok(js.body.includes('class GymApp'));
    console.log('✓ All static files served correctly with proper content');

    console.log('\n======================================================');
    console.log('🎉 ALL 10 TEST SUITES PASSED FLAWLESSLY!');
    console.log('======================================================\n');
  } finally {
    serverProcess.kill();
  }
}

runTests().catch(err => {
  console.error('TEST SUITE FAILED:', err);
  process.exit(1);
});
