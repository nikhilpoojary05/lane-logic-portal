const { api, auth, query, createUser, createLearnerLicense, futureSlot, testTaken } = require('./helpers');
const db = require('../db');

let admin, staff, user, otherUser, ownLL, otherLL;

beforeAll(async () => {
    admin = await createUser({ role: 'Admin' });
    staff = await createUser({ role: 'Staff' });
    user = await createUser();
    otherUser = await createUser();
    ownLL = await createLearnerLicense(user.user_id);
    otherLL = await createLearnerLicense(otherUser.user_id);
});

const fieldErrors = (res) => Object.fromEntries((res.body.errors || []).map((e) => [e.field, e.message]));

describe('error responses', () => {
    test('validation failures list each bad field and keep a single message for the UI', async () => {
        const res = await api().post('/api/auth/register').send({ name: '', email: 'not-an-email', password: '1' });
        expect(res.status).toBe(400);
        expect(Object.keys(fieldErrors(res)).sort()).toEqual(['email', 'name', 'password']);
        expect(res.body.message).toBe(res.body.errors[0].message);
    });

    test('unknown API routes are a JSON 404', async () => {
        const res = await api().get('/api/does-not-exist');
        expect(res.status).toBe(404);
        expect(res.body.success).toBe(false);
    });

    test('malformed JSON is a 400, not a crash', async () => {
        const res = await api().post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Invalid JSON');
    });
});

describe('users', () => {
    test('rejects passwords longer than bcrypt can use', async () => {
        const res = await api()
            .post('/api/auth/register')
            .send({ name: 'Long', email: `long-${Date.now()}@example.test`, password: 'x'.repeat(73) });
        expect(res.status).toBe(400);
    });

    test('admin update rejects an invalid email', async () => {
        const res = await api()
            .put(`/api/auth/users/${user.user_id}`)
            .set(auth(admin.token))
            .send({ name: 'x', email: 'nope', role: 'User' });
        expect(res.status).toBe(400);
        expect(fieldErrors(res).email).toBeDefined();
    });
});

describe('learner licenses', () => {
    const valid = {
        LLR_issue_date: '01/03/2026',
        LLR_expiry_date: '01/09/2026',
        RTO_name: 'Puttur',
        State: 'Karnataka',
        Email: 'applicant@example.test',
        contact_no: '9876543210',
    };
    const apply = (body) => api().post('/api/learner_license').set(auth(user.token)).send({ ...valid, ...body });

    test('stores DD/MM/YYYY dates correctly', async () => {
        const res = await apply({});
        expect(res.status).toBe(200);
        const [row] = await query(
            "SELECT DATE_FORMAT(LLR_issue_date, '%Y-%m-%d') AS issued, DATE_FORMAT(LLR_expiry_date, '%Y-%m-%d') AS expires FROM learner_licenses WHERE ll_id = ?",
            [res.body.llId]
        );
        expect(row).toEqual({ issued: '2026-03-01', expires: '2026-09-01' });
    });

    test.each([
        ['an impossible date', { LLR_issue_date: '31/02/2026' }, 'LLR_issue_date'],
        ['the wrong date format', { LLR_issue_date: '2026-03-01' }, 'LLR_issue_date'],
        ['expiry before issue', { LLR_expiry_date: '01/01/2026' }, 'LLR_expiry_date'],
        ['an RTO name over 20 characters', { RTO_name: 'A'.repeat(21) }, 'RTO_name'],
        ['an invalid email', { Email: 'nope' }, 'Email'],
        ['a missing state', { State: '  ' }, 'State'],
    ])('rejects %s', async (_, body, field) => {
        const res = await apply(body);
        expect(res.status).toBe(400);
        expect(fieldErrors(res)[field]).toBeDefined();
    });

    test('an Admin must say which user the application is for', async () => {
        const res = await api().post('/api/learner_license').set(auth(admin.token)).send(valid);
        expect(res.status).toBe(400);
        expect(fieldErrors(res).user_id).toBeDefined();
    });

    test('an invalid status is rejected', async () => {
        const res = await api()
            .post('/api/learner_license')
            .set(auth(admin.token))
            .send({ ...valid, user_id: user.user_id, status: 'Maybe' });
        expect(res.status).toBe(400);
    });
});

describe('driving licenses', () => {
    let llrNo, otherLlrNo;
    beforeAll(async () => {
        [{ LLR_no: llrNo }] = await query('SELECT LLR_no FROM learner_licenses WHERE ll_id = ?', [ownLL]);
        [{ LLR_no: otherLlrNo }] = await query('SELECT LLR_no FROM learner_licenses WHERE ll_id = ?', [otherLL]);
    });

    const valid = () => ({
        user_id: user.user_id,
        driving_license_no: `KA${Date.now()}`,
        contact_no: '9876543210',
        state: 'Karnataka',
        llr_no: llrNo,
        expiry_date: '2040-01-01',
        status: 'Active',
    });
    const create = (body) => api().post('/api/driving_license').set(auth(admin.token)).send({ ...valid(), ...body });

    test('accepts a valid license', async () => {
        expect((await create({})).status).toBe(200);
    });

    test.each([
        ['a contact number that is not 10 digits', { contact_no: '12345' }, 'contact_no'],
        ['an expiry date in DD/MM/YYYY (the old edit-form bug)', { expiry_date: '01/01/2040' }, 'expiry_date'],
        ['an unknown LLR number', { llr_no: 'NOPE' }, 'llr_no'],
        ['an invalid status', { status: 'Lost' }, 'status'],
    ])('rejects %s', async (_, body, field) => {
        const res = await create(body);
        expect(res.status).toBe(400);
        expect(fieldErrors(res)[field]).toBeDefined();
    });

    test("rejects an LLR number that belongs to a different user", async () => {
        const res = await create({ llr_no: otherLlrNo });
        expect(res.status).toBe(400);
        expect(fieldErrors(res).llr_no).toMatch(/different user/);
    });

    test('a blank expiry date and status get sensible defaults', async () => {
        const res = await create({ expiry_date: '', status: '' });
        expect(res.status).toBe(200);
        const [row] = await query('SELECT status, expiry_date FROM driving_licenses WHERE dl_id = ?', [res.body.dlId]);
        expect(row).toEqual({ status: 'Active', expiry_date: null });
    });
});

describe('vehicles', () => {
    const valid = () => ({
        owner_id: user.user_id,
        vehicle_number: `T${Date.now()}`.slice(0, 20),
        model: 'Alto',
        vehicle_type: 'Four Wheeler',
        chassis_number: '123456',
        color: 'Blue',
    });
    const create = (body) => api().post('/api/vehicles').set(auth(staff.token)).send({ ...valid(), ...body });

    test('accepts a valid vehicle', async () => {
        expect((await create({})).status).toBe(200);
    });

    test.each([
        ['a missing vehicle number', { vehicle_number: '' }, 'vehicle_number'],
        ['a vehicle number over 20 characters', { vehicle_number: 'X'.repeat(21) }, 'vehicle_number'],
        ['a missing chassis number', { chassis_number: '' }, 'chassis_number'],
        ['a missing owner', { owner_id: '' }, 'owner_id'],
    ])('rejects %s', async (_, body, field) => {
        const res = await create(body);
        expect(res.status).toBe(400);
        expect(fieldErrors(res)[field]).toBeDefined();
    });

    test('an owner that does not exist is a 400, not a 500', async () => {
        const res = await create({ owner_id: 999999 });
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('A referenced record does not exist');
    });
});

describe('scheduling a driving test', () => {
    const book = (who, learner_id, slot) => api().post('/api/scheduleTest').set(auth(who.token)).send({ learner_id, ...slot });
    const daysFromNow = (n) => {
        const d = new Date();
        d.setDate(d.getDate() + n);
        const pad = (x) => String(x).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };

    test.each([
        ['today', { test_date: daysFromNow(0), test_time: '10:00' }, 'test_date'],
        ['a date in the past', { test_date: '2020-01-01', test_time: '10:00' }, 'test_date'],
        ['more than 3 months ahead', { test_date: daysFromNow(120), test_time: '10:00' }, 'test_date'],
        ['an impossible date', { test_date: '2026-02-31', test_time: '10:00' }, 'test_date'],
        ['8 AM (before opening)', { test_date: daysFromNow(3), test_time: '08:00' }, 'test_time'],
        ['5 PM (closing time)', { test_date: daysFromNow(3), test_time: '17:00' }, 'test_time'],
        ['a garbled time', { test_date: daysFromNow(3), test_time: '10am' }, 'test_time'],
        ['a missing time', { test_date: daysFromNow(3) }, 'test_time'],
    ])('rejects %s', async (_, slot, field) => {
        const res = await book(user, ownLL, slot);
        expect(res.status).toBe(400);
        expect(fieldErrors(res)[field]).toBeDefined();
    });

    test.each([
        ['Pending', /waiting for approval/],
        ['Rejected', /was rejected/],
    ])('a %s learner license cannot book until it is approved', async (status, message) => {
        const learner = await createUser();
        const ll = await createLearnerLicense(learner.user_id, { status });
        const slot = await futureSlot();
        const refused = await book(learner, ll, slot);
        expect(refused.status).toBe(403);
        expect(refused.body.error).toMatch(message);
        expect(await query('SELECT 1 FROM driving_test WHERE learner_id = ?', [ll])).toHaveLength(0);

        await query("UPDATE learner_licenses SET status = 'Approved' WHERE ll_id = ?", [ll]);
        expect((await book(learner, ll, slot)).status).toBe(200);
    });

    test('a learner cannot hold two scheduled tests at once', async () => {
        const learner = await createUser();
        const ll = await createLearnerLicense(learner.user_id);

        expect((await book(learner, ll, await futureSlot())).status).toBe(200);
        const second = await book(learner, ll, await futureSlot());
        expect(second.status).toBe(409);
        expect(second.body.error).toMatch(/already have a test scheduled/);
    });

    test('after a result is recorded, the learner can book again', async () => {
        const learner = await createUser();
        const ll = await createLearnerLicense(learner.user_id);
        expect((await book(learner, ll, await futureSlot())).status).toBe(200);

        const [{ test_id }] = await query('SELECT test_id FROM driving_test WHERE learner_id = ?', [ll]);
        await testTaken(test_id);
        const result = await api()
            .post('/api/updateTestResult')
            .set(auth(staff.token))
            .send({ test_id, rto_officer_id: staff.user_id, score: 40, status: 'Failed', remarks: '' });
        expect(result.status).toBe(200);

        expect((await book(learner, ll, await futureSlot())).status).toBe(200);
    });

    test('a slot that is already booked is refused', async () => {
        const slot = await futureSlot();
        const a = await createUser();
        const b = await createUser();
        const llA = await createLearnerLicense(a.user_id);
        const llB = await createLearnerLicense(b.user_id);

        expect((await book(a, llA, slot)).status).toBe(200);
        const res = await book(b, llB, slot);
        expect(res.status).toBe(409);
        expect(res.body.error).toMatch(/already booked/);
    });

    test('two simultaneous bookings for the same slot: exactly one wins', async () => {
        const slot = await futureSlot();
        const learners = await Promise.all([createUser(), createUser(), createUser()]);
        const lls = await Promise.all(learners.map((l) => createLearnerLicense(l.user_id)));

        const results = await Promise.all(learners.map((l, i) => book(l, lls[i], slot)));
        const statuses = results.map((r) => r.status).sort();
        expect(statuses).toEqual([200, 409, 409]);

        const [{ n }] = await query(
            "SELECT COUNT(*) AS n FROM driving_test WHERE test_date = ? AND test_time = ? AND status = 'Scheduled'",
            [slot.test_date, slot.test_time]
        );
        expect(n).toBe(1);
    });
});

describe('recording a test result', () => {
    let testId;
    beforeAll(async () => {
        const learner = await createUser();
        const ll = await createLearnerLicense(learner.user_id);
        await api().post('/api/scheduleTest').set(auth(learner.token)).send({ learner_id: ll, ...(await futureSlot()) });
        [{ test_id: testId }] = await query('SELECT test_id FROM driving_test WHERE learner_id = ?', [ll]);
        await testTaken(testId);
    });
    const record = (body) =>
        api()
            .post('/api/updateTestResult')
            .set(auth(staff.token))
            .send({ test_id: testId, rto_officer_id: staff.user_id, score: 70, status: 'Passed', remarks: '', ...body });

    test.each([
        ['a score over 100', { score: 101 }, 'score'],
        ['a negative score', { score: -1 }, 'score'],
        ['an unknown status', { status: 'No Show' }, 'status'],
        ['an officer who is not Staff', { rto_officer_id: () => user.user_id }, 'rto_officer_id'],
    ])('rejects %s', async (_, body, field) => {
        const resolved = Object.fromEntries(Object.entries(body).map(([k, v]) => [k, typeof v === 'function' ? v() : v]));
        const res = await record(resolved);
        expect(res.status).toBe(400);
        expect(fieldErrors(res)[field]).toBeDefined();
    });

    test('blank score and officer are stored as empty, not as errors', async () => {
        const res = await record({ score: '', rto_officer_id: '', status: 'Scheduled' });
        expect(res.status).toBe(200);
        const [row] = await query('SELECT score, rto_officer_id FROM driving_test WHERE test_id = ?', [testId]);
        expect(row).toEqual({ score: null, rto_officer_id: null });
    });
});

describe('connection pool (#15)', () => {
    test('the API keeps working after MySQL drops its connections', async () => {
        // Kill every connection the pool currently holds, as a MySQL restart would
        const conn = await db.promise().getConnection();
        const [ids] = await conn.query('SELECT CONNECTION_ID() AS id');
        conn.release();
        await db.promise().query('SELECT 1'); // make sure the pool has warmed connections
        const [rows] = await db.promise().query(
            'SELECT ID FROM information_schema.PROCESSLIST WHERE DB = DATABASE() AND ID <> CONNECTION_ID()'
        );
        const killer = await require('mysql2/promise').createConnection({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
        });
        for (const { ID } of [...rows, { ID: ids[0].id }]) await killer.query('KILL ?', [ID]).catch(() => {});
        await killer.end();

        // First call may land on a dead connection; the pool must recover without a restart
        await api().get('/api/auth/me').set(auth(user.token));
        const res = await api().get('/api/auth/me').set(auth(user.token));
        expect(res.status).toBe(200);
        expect(res.body.email).toBe(user.email);
    });
});
