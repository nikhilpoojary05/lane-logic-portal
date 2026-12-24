const { api, auth, query, createUser, createLearnerLicense, testTaken } = require('./helpers');
const { SLOT_TIMES, SLOT_CAPACITY, firstBookableDate, lastBookableDate } = require('../booking');

let staff;
beforeAll(async () => {
    staff = await createUser({ role: 'Staff' });
});

const getSlots = (token) => api().get('/api/test-slots').set(auth(token));
const book = (who, learner_id, slot) => api().post('/api/scheduleTest').set(auth(who.token)).send({ learner_id, ...slot });
const slotIn = (body, date, time) => body.days.find((d) => d.date === date).slots.find((s) => s.time === time);

/* A slot the listing says is free, skipping ones other tests in this file have taken */
const used = new Set();
const freeSlot = async (token) => {
    const { body } = await getSlots(token);
    for (const day of body.days) {
        for (const s of day.slots) {
            const key = `${day.date} ${s.time}`;
            if (s.available && !used.has(key)) {
                used.add(key);
                return { test_date: day.date, test_time: s.time };
            }
        }
    }
    throw new Error('no free slot');
};

describe('GET /api/test-slots', () => {
    test('requires login', async () => {
        expect((await api().get('/api/test-slots')).status).toBe(401);
    });

    test('covers tomorrow to 3 months ahead, with the hourly slots 09:00-16:00 each day', async () => {
        const user = await createUser();
        const { status, body } = await getSlots(user.token);

        expect(status).toBe(200);
        expect(body.capacity).toBe(SLOT_CAPACITY);
        expect(body.days[0].date).toBe(firstBookableDate());
        expect(body.days[body.days.length - 1].date).toBe(lastBookableDate());
        expect(body.days.length).toBeGreaterThanOrEqual(89);
        for (const day of body.days) expect(day.slots.map((s) => s.time)).toEqual(SLOT_TIMES);
        expect(SLOT_TIMES).toEqual(['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00']);
    });

    test('a booked slot shows as full, and frees up again once a result is recorded', async () => {
        const learner = await createUser();
        const ll = await createLearnerLicense(learner.user_id);
        const slot = await freeSlot(learner.token);

        expect((await book(learner, ll, slot)).status).toBe(200);
        let { body } = await getSlots(learner.token);
        expect(slotIn(body, slot.test_date, slot.test_time).available).toBe(false);

        const [{ test_id }] = await query('SELECT test_id FROM driving_test WHERE learner_id = ?', [ll]);
        await testTaken(test_id);
        await api()
            .post('/api/updateTestResult')
            .set(auth(staff.token))
            .send({ test_id, rto_officer_id: staff.user_id, score: 80, status: 'Passed', remarks: '' });

        ({ body } = await getSlots(learner.token));
        expect(slotIn(body, slot.test_date, slot.test_time).available).toBe(true);
    });

    test('never says who booked a slot', async () => {
        const user = await createUser();
        const { body } = await getSlots(user.token);
        expect(Object.keys(body.days[0]).sort()).toEqual(['date', 'slots']);
        expect(Object.keys(body.days[0].slots[0]).sort()).toEqual(['available', 'time']);
    });

    test('a slot listed as free can actually be booked', async () => {
        const learner = await createUser();
        const ll = await createLearnerLicense(learner.user_id);
        expect((await book(learner, ll, await freeSlot(learner.token))).status).toBe(200);
    });

    test('bookings must start on the hour, like the listed slots', async () => {
        const learner = await createUser();
        const ll = await createLearnerLicense(learner.user_id);
        const slot = await freeSlot(learner.token);

        const res = await book(learner, ll, { ...slot, test_time: slot.test_time.replace(':00', ':30') });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/on the hour/);
    });
});

describe('GET /api/my-applications', () => {
    test('is for applicants (Users) only', async () => {
        expect((await api().get('/api/my-applications')).status).toBe(401);
        expect((await api().get('/api/my-applications').set(auth(staff.token))).status).toBe(403);
    });

    test('a new user has nothing yet', async () => {
        const user = await createUser();
        const res = await api().get('/api/my-applications').set(auth(user.token));
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ learnerLicense: null, tests: [], drivingLicense: null });
    });

    test('shows the learner license, tests (newest first) and driving license, with dates as stored', async () => {
        const user = await createUser();
        const ll = await createLearnerLicense(user.user_id);
        const [{ LLR_no, issued }] = await query(
            "SELECT LLR_no, DATE_FORMAT(LLR_issue_date, '%Y-%m-%d') AS issued FROM learner_licenses WHERE ll_id = ?",
            [ll]
        );

        // a failed attempt, then a later passed one
        await query(
            "INSERT INTO driving_test (learner_id, test_date, test_time, status, score) VALUES (?, '2026-01-10', '10:00', 'Failed', 40), (?, '2026-02-10', '11:00', 'Passed', 85)",
            [ll, ll]
        );
        await query(
            "INSERT INTO driving_licenses (user_id, driving_license_no, contact_no, state, llr_no, issue_date, expiry_date) VALUES (?, ?, '9876543210', 'Karnataka', ?, '2026-02-11', '2046-02-11')",
            [user.user_id, `DL${Date.now()}`, LLR_no]
        );

        const { body } = await api().get('/api/my-applications').set(auth(user.token));

        expect(body.learnerLicense).toMatchObject({ ll_id: ll, LLR_no, status: 'Approved', issue_date: issued });
        expect(body.tests.map((t) => [t.test_date, t.test_time, t.status, t.score])).toEqual([
            ['2026-02-10', '11:00', 'Passed', 85],
            ['2026-01-10', '10:00', 'Failed', 40],
        ]);
        expect(body.drivingLicense).toMatchObject({ status: 'Active', issue_date: '2026-02-11', expiry_date: '2046-02-11' });
    });

    test("never includes another user's records", async () => {
        const other = await createUser();
        const otherLL = await createLearnerLicense(other.user_id);
        await query("INSERT INTO driving_test (learner_id, test_date, test_time, status) VALUES (?, '2026-03-01', '09:00', 'Failed')", [otherLL]);

        const me = await createUser();
        const { body } = await api().get('/api/my-applications').set(auth(me.token));
        expect(body).toEqual({ learnerLicense: null, tests: [], drivingLicense: null });
    });
});
