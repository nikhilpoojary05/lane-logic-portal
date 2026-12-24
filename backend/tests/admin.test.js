const { api, auth, query, createUser, createLearnerLicense } = require('./helpers');
const { localIsoDate } = require('../utils/dates');

let admin, staff, user;
beforeAll(async () => {
    admin = await createUser({ role: 'Admin' });
    staff = await createUser({ role: 'Staff' });
    user = await createUser();
});

const stats = async () => {
    const res = await api().get('/api/admin/stats').set(auth(admin.token));
    expect(res.status).toBe(200);
    return res.body;
};
const day = (offset) => localIsoDate({ days: offset });
const addTest = (ll, date, status, time = '10:00') =>
    query('INSERT INTO driving_test (learner_id, test_date, test_time, status) VALUES (?, ?, ?, ?)', [ll, date, time, status]);

describe('access', () => {
    test.each([
        ['/api/admin/stats'],
        ['/api/admin/export/users'],
    ])('%s is for Admins only', async (path) => {
        expect((await api().get(path)).status).toBe(401);
        expect((await api().get(path).set(auth(staff.token))).status).toBe(403);
        expect((await api().get(path).set(auth(user.token))).status).toBe(403);
    });
});

describe('GET /api/admin/stats', () => {
    test('has the expected shape, with 14 days of upcoming tests starting today', async () => {
        const s = await stats();
        expect(Object.keys(s).sort()).toEqual(['attention', 'learnerLicenses', 'licenses', 'tests', 'users']);
        expect(s.tests.upcomingByDay).toHaveLength(14);
        expect(s.tests.upcomingByDay[0].date).toBe(day(0));
        expect(s.tests.upcomingByDay[13].date).toBe(day(13));
    });

    test('each figure moves by exactly what is added', async () => {
        const before = await stats();

        // 1 pending LLR from 20 days ago (stale), 1 approved, 1 rejected
        const a = await createUser();
        const b = await createUser();
        const c = await createUser();
        const llA = await createLearnerLicense(a.user_id, { contact_no: '9000000001' });
        const llB = await createLearnerLicense(b.user_id);
        const llC = await createLearnerLicense(c.user_id);
        await query('UPDATE learner_licenses SET status = ?, application_date = DATE_SUB(NOW(), INTERVAL 20 DAY) WHERE ll_id = ?', ['Pending', llA]);
        await query('UPDATE learner_licenses SET status = ? WHERE ll_id = ?', ['Approved', llB]);
        await query('UPDATE learner_licenses SET status = ? WHERE ll_id = ?', ['Rejected', llC]);

        // upcoming: 2 tomorrow, 1 in 3 days, 1 outside the 14-day window
        await addTest(llA, day(1), 'Scheduled', '09:00');
        await addTest(llB, day(1), 'Scheduled', '10:00');
        await addTest(llC, day(3), 'Scheduled', '11:00');
        await addTest(llC, day(20), 'Scheduled', '12:00');

        // results inside the 90-day window: 2 passed, 1 failed; one passed 200 days ago doesn't count
        await addTest(llA, day(-5), 'Passed');
        await addTest(llB, day(-6), 'Passed');
        await addTest(llC, day(-7), 'Failed');
        await addTest(llC, day(-200), 'Passed');

        // a license issued today for B's LLR
        const [[{ LLR_no: llrB }]] = [await query('SELECT LLR_no FROM learner_licenses WHERE ll_id = ?', [llB])];
        await query(
            "INSERT INTO driving_licenses (user_id, driving_license_no, contact_no, state, llr_no, issue_date, expiry_date) VALUES (?, ?, '9000000002', 'Karnataka', ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 20 YEAR))",
            [b.user_id, `ADM${Date.now()}`, llrB]
        );

        const after = await stats();
        const delta = (path) => path.split('.').reduce((o, k) => o[k], after) - path.split('.').reduce((o, k) => o[k], before);

        expect(delta('users.User')).toBe(3);
        expect(delta('learnerLicenses.Pending')).toBe(1);
        expect(delta('learnerLicenses.Approved')).toBe(1);
        expect(delta('learnerLicenses.Rejected')).toBe(1);
        expect(delta('attention.stalePending.count')).toBe(1);
        expect(delta('tests.results.Passed')).toBe(2);
        expect(delta('tests.results.Failed')).toBe(1);
        expect(delta('licenses.active')).toBe(1);
        expect(delta('licenses.issued30Days')).toBe(1);

        const perDay = (s, d) => s.tests.upcomingByDay.find((x) => x.date === d).count;
        expect(perDay(after, day(1)) - perDay(before, day(1))).toBe(2);
        expect(perDay(after, day(3)) - perDay(before, day(3))).toBe(1);

        const { Passed, Failed } = after.tests.results;
        expect(after.tests.passRate).toBeCloseTo(Passed / (Passed + Failed));

        // A passed and has no license (and does have a contact number); B passed and has one
        const waiting = after.attention.passedWithoutLicense;
        expect(waiting.filter((w) => w.email === a.email)).toEqual([expect.objectContaining({ missingContact: false })]);
        expect(waiting.some((w) => w.email === b.email)).toBe(false);
        // C's old pass has no license and no contact number
        expect(waiting.find((w) => w.email === c.email)).toMatchObject({ missingContact: true });
    });
});

describe('GET /api/admin/export/:dataset', () => {
    const exportCsv = (dataset) => api().get(`/api/admin/export/${dataset}`).set(auth(admin.token));

    test.each([
        ['users', 'User ID,Name,Email,Role,Registered'],
        ['learner-licenses', 'ID,LLR number,Applicant,Email,Contact number,Status,Applied,Issued,Expires,RTO,State'],
        ['driving-licenses', 'ID,License number,Holder,Contact number,State,LLR number,Status,Issued,Expires'],
        ['driving-tests', 'Test ID,Applicant,LLR number,Date,Time,Status,Score,RTO officer,Remarks'],
    ])('%s downloads as a dated CSV file with the right columns', async (dataset, header) => {
        const res = await exportCsv(dataset);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/^text\/csv; charset=utf-8/);
        expect(res.headers['content-disposition']).toBe(`attachment; filename="lane-logic-${dataset}-${day(0)}.csv"`);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.text.startsWith('﻿')).toBe(true);
        expect(res.text.slice(1).split('\r\n')[0]).toBe(header);
    });

    test('never contains password hashes or reset codes', async () => {
        await query('UPDATE users SET otp = 654321 WHERE user_id = ?', [user.user_id]);
        const res = await exportCsv('users');
        expect(res.text).not.toMatch(/\$2[aby]\$/); // bcrypt hash prefix
        expect(res.text).not.toContain('654321');
        expect(res.text.toLowerCase()).not.toMatch(/password|otp/);
    });

    test('a name that would run as a spreadsheet formula is exported as plain text', async () => {
        const sneaky = await createUser();
        await query('UPDATE users SET name = ? WHERE user_id = ?', ['=HYPERLINK("http://evil.test","Click")', sneaky.user_id]);
        const res = await exportCsv('users');
        const line = res.text.split('\r\n').find((l) => l.startsWith(`${sneaky.user_id},`));
        expect(line).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`);
    });

    test('timestamps are local time, not UTC ISO strings', async () => {
        const res = await exportCsv('users');
        const line = res.text.split('\r\n').find((l) => l.startsWith(`${admin.user_id},`));
        expect(line).toMatch(/,\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
        expect(res.text).not.toMatch(/T\d{2}:\d{2}:\d{2}\.\d{3}Z/);
    });

    test('an unknown dataset is a 404', async () => {
        expect((await exportCsv('passwords')).status).toBe(404);
    });
});
