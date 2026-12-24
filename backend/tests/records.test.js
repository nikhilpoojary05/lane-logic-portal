const { api, auth, query, createUser, createLearnerLicense, futureSlot, testTaken } = require('./helpers');

let admin, staff, user, otherUser, ownLL, otherLL;

beforeAll(async () => {
    admin = await createUser({ role: 'Admin' });
    staff = await createUser({ role: 'Staff' });
    user = await createUser();
    otherUser = await createUser();
    ownLL = await createLearnerLicense(user.user_id);
    otherLL = await createLearnerLicense(otherUser.user_id);
});

describe('user-details', () => {
    test("returns the logged-in user's record and ignores ?user_id", async () => {
        const res = await api().get(`/api/user-details?user_id=${otherUser.user_id}`).set(auth(user.token));
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ email: user.email, ll_id: ownLL });
    });
});

describe('learner license applications', () => {
    const application = {
        LLR_no: `APP${Date.now()}`,
        LLR_issue_date: '01/03/2026',
        LLR_expiry_date: '01/09/2026',
        RTO_name: 'Puttur',
        State: 'Karnataka',
        Email: 'applicant@example.test',
        contact_no: '9876543210'
    };

    test('a User can only apply for themselves, always as Pending', async () => {
        const res = await api()
            .post('/api/learner_license')
            .set(auth(user.token))
            .send({ ...application, user_id: otherUser.user_id, status: 'Approved' });
        expect(res.status).toBe(200);

        const [row] = await query('SELECT user_id, status, LLR_issue_date FROM learner_licenses WHERE ll_id = ?', [res.body.llId]);
        expect(row.user_id).toBe(user.user_id);
        expect(row.status).toBe('Pending');
    });

    test('an Admin can create one for any user with any status', async () => {
        const res = await api()
            .post('/api/learner_license')
            .set(auth(admin.token))
            .send({ ...application, LLR_no: `ADM${Date.now()}`, user_id: otherUser.user_id, status: 'Approved' });
        expect(res.status).toBe(200);

        const [row] = await query('SELECT user_id, status FROM learner_licenses WHERE ll_id = ?', [res.body.llId]);
        expect(row).toEqual({ user_id: otherUser.user_id, status: 'Approved' });
    });

    test('accepts emails longer than 20 characters (column was widened)', async () => {
        const res = await api()
            .post('/api/learner_license')
            .set(auth(user.token))
            .send({ ...application, LLR_no: `LONG${Date.now()}`, Email: 'a-rather-long-address@example.test' });
        expect(res.status).toBe(200);
    });

    test('the server assigns the LLR number and ignores one sent by the client', async () => {
        const res = await api()
            .post('/api/learner_license')
            .set(auth(user.token))
            .send({ ...application, LLR_no: 'KA0001' });
        expect(res.status).toBe(200);
        expect(res.body.LLR_no).toMatch(/^KA\d{6}$/);

        const [row] = await query('SELECT LLR_no FROM learner_licenses WHERE ll_id = ?', [res.body.llId]);
        expect(row.LLR_no).toBe(res.body.LLR_no);
    });

    test('editing an LLR to a number already in use is a 409 with a generic message', async () => {
        const [taken] = await query('SELECT LLR_no FROM learner_licenses WHERE ll_id = ?', [otherLL]);
        const res = await api()
            .put(`/api/learner_license/${ownLL}`)
            .set(auth(admin.token))
            .send({ ...application, user_id: user.user_id, status: 'Pending', LLR_no: taken.LLR_no });
        expect(res.status).toBe(409);
        expect(res.body.message).toBe('A record with this value already exists');
        expect(JSON.stringify(res.body)).not.toMatch(/sql|Duplicate entry/i);
    });
});

describe('driving tests', () => {
    test('a User can schedule a test on their own learner license', async () => {
        const res = await api().post('/api/scheduleTest').set(auth(user.token)).send({ ...(await futureSlot()), learner_id: ownLL });
        expect(res.status).toBe(200);
    });

    test("a User cannot schedule on someone else's learner license", async () => {
        const res = await api().post('/api/scheduleTest').set(auth(user.token)).send({ ...(await futureSlot()), learner_id: otherLL });
        expect(res.status).toBe(403);
    });

    test('scheduling requires learner_id, date and time', async () => {
        const res = await api().post('/api/scheduleTest').set(auth(user.token)).send({ learner_id: ownLL });
        expect(res.status).toBe(400);
    });

    test('a User sees only their own results; Staff see anyone\'s', async () => {
        const own = await api().get(`/api/getTestResults/${ownLL}`).set(auth(user.token));
        expect(own.status).toBe(200);
        expect(own.body.length).toBeGreaterThan(0);

        expect((await api().get(`/api/getTestResults/${otherLL}`).set(auth(user.token))).status).toBe(403);
        expect((await api().get(`/api/getTestResults/${ownLL}`).set(auth(staff.token))).status).toBe(200);
    });

    test('Staff can record a result', async () => {
        const [test] = await query('SELECT test_id FROM driving_test WHERE learner_id = ? LIMIT 1', [ownLL]);
        await testTaken(test.test_id);
        const res = await api()
            .post('/api/updateTestResult')
            .set(auth(staff.token))
            .send({ test_id: test.test_id, rto_officer_id: staff.user_id, score: 85, status: 'Passed', remarks: 'Good' });
        expect(res.status).toBe(200);

        const [row] = await query('SELECT status, score FROM driving_test WHERE test_id = ?', [test.test_id]);
        expect(row).toEqual({ status: 'Passed', score: 85 });
    });
});

describe('lookups', () => {
    test('/auth/users/rto lists only Staff', async () => {
        const res = await api().get('/api/auth/users/rto').set(auth(admin.token));
        expect(res.status).toBe(200);
        expect(res.body.map((u) => u.user_id)).toContain(staff.user_id);
        expect(res.body.map((u) => u.user_id)).not.toContain(user.user_id);
    });

    test('/llr/:value finds a learner license by number', async () => {
        const [ll] = await query('SELECT LLR_no FROM learner_licenses WHERE ll_id = ?', [ownLL]);
        const res = await api().get(`/api/llr/${ll.LLR_no}`).set(auth(admin.token));
        expect(res.status).toBe(200);
        expect(res.body.ll_id).toBe(ownLL);
    });

    test('/auth/users never exposes passwords or OTPs', async () => {
        const res = await api().get('/api/auth/users').set(auth(admin.token));
        expect(res.status).toBe(200);
        expect(Object.keys(res.body[0]).sort()).toEqual(['email', 'name', 'role', 'user_id']);
    });
});

describe('admin user management', () => {
    test('an Admin can create a Staff account', async () => {
        const email = `new-staff-${Date.now()}@example.test`;
        const res = await api()
            .post('/api/auth/users')
            .set(auth(admin.token))
            .send({ name: 'New Staff', email, password: 'secret123', role: 'Staff' });
        expect(res.status).toBe(201);

        const [row] = await query('SELECT role FROM users WHERE email = ?', [email]);
        expect(row.role).toBe('Staff');
    });

    test('roles outside Admin/Staff/User are rejected', async () => {
        const res = await api()
            .put(`/api/auth/users/${user.user_id}`)
            .set(auth(admin.token))
            .send({ name: 'x', email: user.email, role: 'Superuser' });
        expect(res.status).toBe(400);
    });
});

describe('dates in API responses', () => {
    const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;

    test('calendar dates are plain YYYY-MM-DD, not shifted UTC timestamps', async () => {
        await query(
            "INSERT INTO driving_test (learner_id, test_date, test_time, status) VALUES (?, '2026-02-27', '10:00', 'Failed')",
            [ownLL]
        );

        const [llrs, dls, tests, results] = await Promise.all([
            api().get('/api/learner_license').set(auth(admin.token)),
            api().get('/api/driving_license').set(auth(admin.token)),
            api().get('/api/driving_test').set(auth(staff.token)),
            api().get(`/api/getTestResults/${ownLL}`).set(auth(user.token)),
        ]);

        const ownLlr = llrs.body.find((l) => l.ll_id === ownLL);
        expect(ownLlr.LLR_issue_date).toMatch(PLAIN_DATE);
        expect(ownLlr.LLR_expiry_date).toMatch(PLAIN_DATE);
        expect(dls.body.length).toBeGreaterThan(0);
        for (const dl of dls.body) expect(dl.issue_date).toMatch(PLAIN_DATE);
        expect(tests.body.find((t) => t.learner_id === ownLL && t.test_date === '2026-02-27')).toBeDefined();
        expect(results.body.map((t) => t.test_date)).toContain('2026-02-27');
    });
});
