const http = require('http');
const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { hashPassword } = require('../utils/passwords');
const { signToken } = require('../middleware/auth');

// One server per test file, always closed. Passing `app` to supertest instead
// starts a server per request that only closes when the request completes, so
// a test that throws while building a request would leave Jest hanging.
const server = http.createServer(app).listen(0);

afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.end();
});

const query = async (sql, params) => (await db.promise().query(sql, params))[0];

let counter = 0;

/* Insert a user directly and return it with a ready-to-use token.
   Emails are unique per call so test files don't collide. */
const createUser = async ({ role = 'User', password = 'password123' } = {}) => {
    const email = `${role.toLowerCase()}-${process.pid}-${Date.now()}-${++counter}@example.test`;
    const result = await query(
        'INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)',
        [`Test ${role}`, email, await hashPassword(password), role]
    );
    const user = { user_id: result.insertId, email, password, role };
    return { ...user, token: signToken(user) };
};

/* Give a user a learner license (approved, so they can book tests) and return its ll_id. Without contact_no it is
   like an application from before contact numbers were collected. */
const createLearnerLicense = async (user_id, { contact_no = null, status = 'Approved' } = {}) => {
    const result = await query(
        `INSERT INTO learner_licenses (user_id, LLR_no, LLR_issue_date, LLR_expiry_date, RTO_name, State, Email, contact_no, status)
         VALUES (?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 6 MONTH), 'Test RTO', 'Karnataka', 'x@example.test', ?, ?)`,
        [user_id, `T${process.pid}${Date.now()}${++counter}`, contact_no, status]
    );
    return result.insertId;
};

/* A bookable test slot (2+ days ahead, 09:00–16:00) that no scheduled test in the
   database uses and this file hasn't handed out yet. Test files share one database
   but not module state (or even process.env), so the database is the only reliable
   record of which slots other files have taken. */
const handedOut = new Set();
const futureSlot = async () => {
    const rows = await query(
        "SELECT DATE_FORMAT(test_date, '%Y-%m-%d') AS d, TIME_FORMAT(test_time, '%H:%i') AS t FROM driving_test WHERE status = 'Scheduled'"
    );
    const taken = new Set(rows.map((r) => `${r.d} ${r.t}`));
    const pad = (x) => String(x).padStart(2, '0');

    for (let n = 0; n < 8 * 80; n++) {
        const day = new Date();
        day.setDate(day.getDate() + 2 + Math.floor(n / 8));
        const slot = {
            test_date: `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`,
            test_time: `${pad(9 + (n % 8))}:00`,
        };
        const key = `${slot.test_date} ${slot.test_time}`;
        if (!taken.has(key) && !handedOut.has(key)) {
            handedOut.add(key);
            return slot;
        }
    }
    throw new Error('No free test slots left in the next 80 days');
};

/* Results can only be recorded once a test has taken place: move its date to today */
const testTaken = (test_id) => query('UPDATE driving_test SET test_date = CURDATE() WHERE test_id = ?', [test_id]);

const api = () => request(server);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { api, auth, query, createUser, createLearnerLicense, futureSlot, testTaken };
