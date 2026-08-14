/**
 * test_api.js  — AAI Hardware Resources API Smoke Test
 * ======================================================
 * Tests all major endpoints against a running server at localhost:3000.
 * No extra dependencies needed (uses Node.js built-in http module).
 *
 * Usage:
 *   node test_api.js
 *   npm test
 */

'use strict';

const http = require('http');

const PORT    = 3000;
const TIMEOUT = 8000; // ms per request

let passed = 0;
let failed = 0;
let total  = 0;

// ─────────────────────────────────────────────────────────────────────────────
// Helper: Make an HTTP request and return { statusCode, body }
// ─────────────────────────────────────────────────────────────────────────────
function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const postData = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: PORT,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {})
      }
    };

    const req = http.request(options, (res) => {
      let raw = '';
      res.on('data', chunk => (raw += chunk));
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(raw); } catch (_) { parsed = raw; }
        resolve({ statusCode: res.statusCode, body: parsed });
      });
    });

    req.setTimeout(TIMEOUT, () => {
      req.destroy();
      reject(new Error('TIMEOUT after ' + TIMEOUT + 'ms'));
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper: Assert a test
// ─────────────────────────────────────────────────────────────────────────────
function assert(name, condition, detail) {
  total++;
  if (condition) {
    console.log('  \u2705  PASS  ' + name);
    passed++;
  } else {
    console.log('  \u274c  FAIL  ' + name + (detail ? ' -> ' + detail : ''));
    failed++;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper: Check server is reachable
// ─────────────────────────────────────────────────────────────────────────────
async function checkServerReachable() {
  try {
    await request('GET', '/');
    return true;
  } catch (e) {
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST SUITES
// ─────────────────────────────────────────────────────────────────────────────

async function testAuth() {
  console.log('\n[AUTH] Authentication Endpoints');

  try {
    const r = await request('POST', '/api/login', { username: '__invalid__', password: 'badpass' });
    assert('POST /api/login - wrong user -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/login - wrong user -> 404', false, e.message); }

  try {
    const r = await request('POST', '/api/login', {});
    assert('POST /api/login - empty body -> 400 or 404', r.statusCode === 404 || r.statusCode === 400, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/login - empty body -> 400 or 404', false, e.message); }

  try {
    const r = await request('POST', '/api/user-login', { username: '__invalid__', password: 'badpass' });
    assert('POST /api/user-login - wrong user -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/user-login - wrong user -> 404', false, e.message); }

  try {
    const r = await request('POST', '/api/superadminlogin', { username: '__invalid__', password: 'badpass' });
    assert('POST /api/superadminlogin - wrong user -> 401', r.statusCode === 401, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/superadminlogin - wrong user -> 401', false, e.message); }

  try {
    const r = await request('POST', '/api/technician-login', { username: '__invalid__', password: 'badpass' });
    assert('POST /api/technician-login - wrong user -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/technician-login - wrong user -> 404', false, e.message); }

  try {
    const r = await request('POST', '/api/reset-password', {});
    assert('POST /api/reset-password - missing fields -> 400', r.statusCode === 400, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/reset-password - missing fields -> 400', false, e.message); }

  try {
    const r = await request('POST', '/api/reset-password', { identifier: '__invalid__', newPassword: 'NewPass123' });
    assert('POST /api/reset-password - bad user -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/reset-password - bad user -> 404', false, e.message); }

  try {
    const r = await request('GET', '/api/users/INVALID_EMP_999');
    assert('GET /api/users/:emp_id - not found -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/users/:emp_id - not found -> 404', false, e.message); }

  try {
    const r = await request('GET', '/api/superadmin/users');
    assert('GET /api/superadmin/users -> 200', r.statusCode === 200, 'got ' + r.statusCode);
    assert('GET /api/superadmin/users -> array', Array.isArray(r.body), 'type=' + typeof r.body);
  } catch (e) { assert('GET /api/superadmin/users -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/technicians');
    assert('GET /api/technicians -> 200', r.statusCode === 200, 'got ' + r.statusCode);
    assert('GET /api/technicians -> array', Array.isArray(r.body), 'type=' + typeof r.body);
  } catch (e) { assert('GET /api/technicians -> 200', false, e.message); }

  try {
    const r = await request('POST', '/api/superadmin/add-user', { name: 'Test' });
    assert('POST /api/superadmin/add-user - missing fields -> 400', r.statusCode === 400, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/superadmin/add-user - missing fields -> 400', false, e.message); }

  try {
    const r = await request('POST', '/api/superadmin/add-user', {
      name: 'Test', emp_id: 'TST999', dept: 'IT', username: 'test_aai_smoke',
      password: 'Pass12345', role: 'InvalidRole'
    });
    assert('POST /api/superadmin/add-user - invalid role -> 400', r.statusCode === 400, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/superadmin/add-user - invalid role -> 400', false, e.message); }
}

async function testDashboard() {
  console.log('\n[DASHBOARD] Dashboard Endpoints');

  try {
    const r = await request('GET', '/api/dashboard/stats');
    assert('GET /api/dashboard/stats -> 200', r.statusCode === 200, 'got ' + r.statusCode);
    assert('GET /api/dashboard/stats -> has total', r.body && typeof r.body.total !== 'undefined', JSON.stringify(r.body || {}).substring(0, 60));
  } catch (e) { assert('GET /api/dashboard/stats -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/user/dashboard/stats');
    assert('GET /api/user/dashboard/stats - no emp_id -> 400', r.statusCode === 400, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/user/dashboard/stats - no emp_id -> 400', false, e.message); }

  try {
    const r = await request('GET', '/api/user/dashboard/stats?emp_id=NONE');
    assert('GET /api/user/dashboard/stats?emp_id=X -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/user/dashboard/stats?emp_id=X -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/user/dashboard/activity');
    assert('GET /api/user/dashboard/activity - no emp_id -> 400', r.statusCode === 400, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/user/dashboard/activity - no emp_id -> 400', false, e.message); }

  try {
    const r = await request('GET', '/api/user/dashboard/activity?emp_id=NONE');
    assert('GET /api/user/dashboard/activity?emp_id=X -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/user/dashboard/activity?emp_id=X -> 200', false, e.message); }
}

async function testTickets() {
  console.log('\n[TICKETS] Hardware Request Ticket Endpoints');

  try {
    const r = await request('GET', '/api/tickets/');
    assert('GET /api/tickets/ -> 200', r.statusCode === 200, 'got ' + r.statusCode);
    assert('GET /api/tickets/ -> has tickets array', r.body && Array.isArray(r.body.tickets), JSON.stringify(r.body || {}).substring(0, 60));
  } catch (e) { assert('GET /api/tickets/ -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/tickets/stats');
    assert('GET /api/tickets/stats -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/tickets/stats -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/tickets/filter-options');
    assert('GET /api/tickets/filter-options -> 200', r.statusCode === 200, 'got ' + r.statusCode);
    assert('GET /api/tickets/filter-options -> has departments', r.body && Array.isArray(r.body.departments), '');
  } catch (e) { assert('GET /api/tickets/filter-options -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/tickets/user/NONEXISTENT_EMP');
    assert('GET /api/tickets/user/:emp_id -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/tickets/user/:emp_id -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/tickets/?search=test');
    assert('GET /api/tickets/?search=test -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/tickets/?search=test -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/tickets/?page=1&limit=3');
    assert('GET /api/tickets/?page=1&limit=3 -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/tickets/?page=1&limit=3 -> 200', false, e.message); }
}

async function testIssues() {
  console.log('\n[ISSUES] Hardware Issue Endpoints');

  try {
    const r = await request('GET', '/api/issues/');
    assert('GET /api/issues/ -> 200', r.statusCode === 200, 'got ' + r.statusCode);
    assert('GET /api/issues/ -> has issues array', r.body && Array.isArray(r.body.issues), JSON.stringify(r.body || {}).substring(0, 60));
  } catch (e) { assert('GET /api/issues/ -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/issues/stats');
    assert('GET /api/issues/stats -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/issues/stats -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/issues/filter-options');
    assert('GET /api/issues/filter-options -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/issues/filter-options -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/issues/?search=test');
    assert('GET /api/issues/?search=test -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/issues/?search=test -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/issues/?priority=High');
    assert('GET /api/issues/?priority=High -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/issues/?priority=High -> 200', false, e.message); }
}

async function testInventory() {
  console.log('\n[INVENTORY] Inventory Endpoints');

  try {
    const r = await request('GET', '/api/inventory/');
    assert('GET /api/inventory/ -> 200', r.statusCode === 200, 'got ' + r.statusCode);
    assert('GET /api/inventory/ -> has items', r.body && Array.isArray(r.body.items), JSON.stringify(r.body || {}).substring(0, 80));
  } catch (e) { assert('GET /api/inventory/ -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/inventory/?page=1&limit=5');
    assert('GET /api/inventory/?page=1&limit=5 -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/inventory/?page=1&limit=5 -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/inventory/predict');
    assert('GET /api/inventory/predict -> 200', r.statusCode === 200, 'got ' + r.statusCode);
    assert('GET /api/inventory/predict -> has predictions', r.body && Array.isArray(r.body.predictions), JSON.stringify(r.body || {}).substring(0, 80));
  } catch (e) { assert('GET /api/inventory/predict -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/inventory/predict?months=3');
    assert('GET /api/inventory/predict?months=3 -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/inventory/predict?months=3 -> 200', false, e.message); }
}

async function testProfile() {
  console.log('\n[PROFILE] Profile Endpoints');

  try {
    const r = await request('GET', '/api/profile');
    assert('GET /api/profile - no emp_id -> 400', r.statusCode === 400, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/profile - no emp_id -> 400', false, e.message); }

  try {
    const r = await request('GET', '/api/profile?emp_id=INVALID_EMP_XYZ');
    assert('GET /api/profile?emp_id=INVALID -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/profile?emp_id=INVALID -> 404', false, e.message); }

  try {
    const r = await request('GET', '/api/profile/INVALID_IDENTIFIER');
    assert('GET /api/profile/:id - not found -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/profile/:id - not found -> 404', false, e.message); }

  try {
    const r = await request('GET', '/api/user/profile');
    assert('GET /api/user/profile - no emp_id -> 400', r.statusCode === 400, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/user/profile - no emp_id -> 400', false, e.message); }

  try {
    const r = await request('GET', '/api/user/profile?emp_id=INVALID_EMP_XYZ');
    assert('GET /api/user/profile?emp_id=INVALID -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/user/profile?emp_id=INVALID -> 404', false, e.message); }
}

async function testIssueRequests() {
  console.log('\n[ISSUE REQUESTS] Issue Request Endpoints');

  try {
    const r = await request('GET', '/api/issue-requests');
    assert('GET /api/issue-requests -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/issue-requests -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/issue-requests?emp_id=NONEXISTENT');
    assert('GET /api/issue-requests?emp_id=X -> 200', r.statusCode === 200, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/issue-requests?emp_id=X -> 200', false, e.message); }

  try {
    const r = await request('GET', '/api/issue-requests/000000000000000000000000');
    assert('GET /api/issue-requests/:id - bad id -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/issue-requests/:id - bad id -> 404', false, e.message); }
}

async function testAIAnalysis() {
  console.log('\n[AI ANALYSIS] AI Analysis Endpoint');

  try {
    const r = await request('POST', '/api/aianalysis/000000000000000000000000', {});
    assert('POST /api/aianalysis/:id - bad id -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/aianalysis/:id - bad id -> 404', false, e.message); }
}

async function testNotFound() {
  console.log('\n[404] Unknown Route Handling');

  try {
    const r = await request('GET', '/api/nonexistent_route_xyz');
    assert('GET /api/nonexistent -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('GET /api/nonexistent -> 404', false, e.message); }

  try {
    const r = await request('POST', '/api/totally_unknown', {});
    assert('POST /api/unknown -> 404', r.statusCode === 404, 'got ' + r.statusCode);
  } catch (e) { assert('POST /api/unknown -> 404', false, e.message); }
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN RUNNER
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const line = '='.repeat(60);
  console.log(line);
  console.log('  AAI Hardware Resources - API Smoke Tests');
  console.log('  Target: http://localhost:' + PORT);
  console.log(line);

  console.log('\nChecking if server is reachable at localhost:' + PORT + ' ...');
  const reachable = await checkServerReachable();
  if (!reachable) {
    console.error('\nSERVER IS NOT RUNNING!');
    console.error('Please start the server first: node server.js');
    process.exit(1);
  }
  console.log('Server is reachable.\n');

  await testAuth();
  await testDashboard();
  await testTickets();
  await testIssues();
  await testInventory();
  await testProfile();
  await testIssueRequests();
  await testAIAnalysis();
  await testNotFound();

  console.log('\n' + line);
  console.log('  TEST SUMMARY');
  console.log(line);
  console.log('  Total  : ' + total);
  console.log('  Passed : ' + passed);
  console.log('  Failed : ' + failed);
  console.log(line);

  if (failed > 0) {
    console.log('\nSome tests failed. Review the output above.\n');
    process.exit(1);
  } else {
    console.log('\nAll tests passed!\n');
    process.exit(0);
  }
}

main().catch(function(err) {
  console.error('\nFatal error running tests:', err);
  process.exit(1);
});
