// nodemailer is mocked: nothing here sends real email
const mockSendMail = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: mockSendMail }) }));

const { api, auth, query, createUser, createLearnerLicense, futureSlot, testTaken } = require('./helpers');
const { LICENSE_VALIDITY_YEARS } = require('../licensing');

let staff, admin;
beforeAll(async () => {
    staff = await createUser({ role: 'Staff' });
    admin = await createUser({ role: 'Admin' });
});
beforeEach(() => {
    mockSendMail.mockReset();
    mockSendMail.mockResolvedValue({});
    delete process.env.NOTIFY_BY_EMAIL;
});

const application = {
    LLR_issue_date: '01/03/2026',
    LLR_expiry_date: '01/09/2026',
    RTO_name: 'Puttur',
    State: 'Karnataka',
    Email: 'applicant@example.test',
};

/* An applicant who applied through the app (so their LLR has a contact number) */
const applicantWithLLR = async (contact_no = '9876543210') => {
    const user = await createUser();
    const res = await api().post('/api/learner_license').set(auth(user.token)).send({ ...application, contact_no });
    expect(res.status).toBe(200);
    await query("UPDATE learner_licenses SET status = 'Approved' WHERE ll_id = ?", [res.body.llId]);
    return { user, ll: res.body.llId, llrNo: res.body.LLR_no };
};

const bookTest = async (user, ll) => {
    const res = await api().post('/api/scheduleTest').set(auth(user.token)).send({ learner_id: ll, ...(await futureSlot()) });
    expect(res.status).toBe(200);
    const [{ test_id }] = await query("SELECT test_id FROM driving_test WHERE learner_id = ? AND status = 'Scheduled'", [ll]);
    return test_id;
};

const recordResult = async (test_id, status, score = 80) => {
    await testTaken(test_id);
    return api()
        .post('/api/updateTestResult')
        .set(auth(staff.token))
        .send({ test_id, rto_officer_id: staff.user_id, score, status, remarks: '' });
};

const licensesFor = (llrNo) => query('SELECT * FROM driving_licenses WHERE llr_no = ?', [llrNo]);

describe('contact number on learner license applications', () => {
    test('applicants must give a 10-digit contact number', async () => {
        const user = await createUser();
        const missing = await api().post('/api/learner_license').set(auth(user.token)).send(application);
        expect(missing.status).toBe(400);
        expect(missing.body.errors.map((e) => e.field)).toContain('contact_no');

        const bad = await api().post('/api/learner_license').set(auth(user.token)).send({ ...application, contact_no: '12345' });
        expect(bad.status).toBe(400);
    });

    test('the number is stored with the application', async () => {
        const { ll } = await applicantWithLLR('9123456780');
        const [row] = await query('SELECT contact_no FROM learner_licenses WHERE ll_id = ?', [ll]);
        expect(row.contact_no).toBe('9123456780');
    });

    test('admins may leave it blank, and an admin edit without one keeps the existing number', async () => {
        const user = await createUser();
        const created = await api().post('/api/learner_license').set(auth(admin.token)).send({ ...application, user_id: user.user_id });
        expect(created.status).toBe(200);

        const { ll, llrNo } = await applicantWithLLR('9000000001');
        const edit = await api()
            .put(`/api/learner_license/${ll}`)
            .set(auth(admin.token))
            .send({ ...application, user_id: (await query('SELECT user_id FROM learner_licenses WHERE ll_id = ?', [ll]))[0].user_id, LLR_no: llrNo, status: 'Approved' });
        expect(edit.status).toBe(200);
        const [row] = await query('SELECT contact_no, status FROM learner_licenses WHERE ll_id = ?', [ll]);
        expect(row).toEqual({ contact_no: '9000000001', status: 'Approved' });
    });
});

describe('issuing a driving license when a test is passed', () => {
    test('passing issues an active license from the LLR, valid for 20 years', async () => {
        const { user, ll, llrNo } = await applicantWithLLR('9876500001');
        const testId = await bookTest(user, ll);

        const res = await recordResult(testId, 'Passed', 88);
        expect(res.status).toBe(200);
        expect(res.body.license.issued).toBe(true);
        expect(res.body.license.license.driving_license_no).toMatch(new RegExp(`^KA${new Date().getFullYear()}\\d{9}$`));

        const [dl] = await licensesFor(llrNo);
        expect(dl).toMatchObject({ user_id: user.user_id, contact_no: '9876500001', state: 'Karnataka', status: 'Active' });
        const [{ years, issuedToday }] = await query(
            'SELECT TIMESTAMPDIFF(YEAR, issue_date, expiry_date) AS years, issue_date = CURDATE() AS issuedToday FROM driving_licenses WHERE dl_id = ?',
            [dl.dl_id]
        );
        expect(years).toBe(LICENSE_VALIDITY_YEARS);
        expect(issuedToday).toBe(1);

        // and it shows up on the applicant's timeline data
        const mine = await api().get('/api/my-applications').set(auth(user.token));
        expect(mine.body.drivingLicense.driving_license_no).toBe(dl.driving_license_no);
    });

    test('saving Passed again does not issue a second license', async () => {
        const { user, ll, llrNo } = await applicantWithLLR();
        const testId = await bookTest(user, ll);
        await recordResult(testId, 'Passed');

        const again = await recordResult(testId, 'Passed', 90);
        expect(again.body.license).toMatchObject({ issued: false, reason: 'already_issued' });
        expect(await licensesFor(llrNo)).toHaveLength(1);
    });

    test('two Passed results saved at the same moment still give one license', async () => {
        const { user, ll, llrNo } = await applicantWithLLR();
        const testId = await bookTest(user, ll);

        const results = await Promise.all([recordResult(testId, 'Passed'), recordResult(testId, 'Passed')]);
        expect(results.map((r) => r.status)).toEqual([200, 200]);
        expect(results.filter((r) => r.body.license.issued)).toHaveLength(1);
        expect(await licensesFor(llrNo)).toHaveLength(1);
    });

    test('failing issues nothing', async () => {
        const { user, ll, llrNo } = await applicantWithLLR();
        const res = await recordResult(await bookTest(user, ll), 'Failed', 30);
        expect(res.status).toBe(200);
        expect(res.body.license).toBeNull();
        expect(await licensesFor(llrNo)).toHaveLength(0);
    });

    test('an older LLR without a contact number is passed but not licensed, and says why', async () => {
        const user = await createUser();
        const ll = await createLearnerLicense(user.user_id); // no contact number
        const res = await recordResult(await bookTest(user, ll), 'Passed');

        expect(res.status).toBe(200);
        expect(res.body.license).toEqual({ issued: false, reason: 'missing_contact' });
        const [{ status }] = await query('SELECT status FROM driving_test WHERE learner_id = ?', [ll]);
        expect(status).toBe('Passed');
    });

    test('a result cannot be recorded before the test date, so no license is issued early', async () => {
        const { user, ll, llrNo } = await applicantWithLLR();
        const testId = await bookTest(user, ll); // booked in the future; not moved to today

        const res = await api()
            .post('/api/updateTestResult')
            .set(auth(staff.token))
            .send({ test_id: testId, rto_officer_id: staff.user_id, score: 90, status: 'Passed', remarks: '' });

        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/can be recorded from that day/);
        const [{ status }] = await query('SELECT status FROM driving_test WHERE test_id = ?', [testId]);
        expect(status).toBe('Scheduled');
        expect(await licensesFor(llrNo)).toHaveLength(0);
    });

    test('a future test can still be saved as Scheduled (e.g. to assign the officer)', async () => {
        const { user, ll } = await applicantWithLLR();
        const testId = await bookTest(user, ll);

        const res = await api()
            .post('/api/updateTestResult')
            .set(auth(staff.token))
            .send({ test_id: testId, rto_officer_id: staff.user_id, score: '', status: 'Scheduled', remarks: '' });
        expect(res.status).toBe(200);
        const [{ rto_officer_id }] = await query('SELECT rto_officer_id FROM driving_test WHERE test_id = ?', [testId]);
        expect(rto_officer_id).toBe(staff.user_id);
    });

    test('an unknown test is a 404', async () => {
        expect((await recordResult(999999, 'Passed')).status).toBe(404);
    });
});

describe('email notifications', () => {
    const subjects = () => mockSendMail.mock.calls.map(([m]) => m.subject);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // Emails go out after the response (so nobody waits on Gmail), so wait for them
    const waitForEmails = async (count) => {
        for (let i = 0; i < 40 && mockSendMail.mock.calls.length < count; i++) await sleep(50);
        await sleep(100); // and give any unexpected extra email time to show up
    };

    test('are off unless NOTIFY_BY_EMAIL=1', async () => {
        const { user, ll } = await applicantWithLLR();
        await recordResult(await bookTest(user, ll), 'Passed');
        await sleep(500);
        expect(mockSendMail).not.toHaveBeenCalled();
    });

    test('when on: booking, passing and the issued license each email the applicant', async () => {
        process.env.NOTIFY_BY_EMAIL = '1';
        const { user, ll } = await applicantWithLLR();

        const testId = await bookTest(user, ll);
        await waitForEmails(1);
        expect(subjects()).toEqual(['Your driving test is booked']);
        expect(mockSendMail.mock.calls[0][0].to).toBe(user.email);

        mockSendMail.mockClear();
        await recordResult(testId, 'Passed', 91);
        await waitForEmails(2);
        expect(subjects()).toEqual(['Your driving test result: Passed', 'Your driving license has been issued']);
        expect(mockSendMail.mock.calls[0][0].text).toContain('score of 91');
        expect(mockSendMail.mock.calls[1][0].text).toMatch(/KA\d{13}/);
        expect(mockSendMail.mock.calls.every(([m]) => m.to === user.email)).toBe(true);
    });

    test('a failed test gets a result email that mentions the retest, once', async () => {
        process.env.NOTIFY_BY_EMAIL = '1';
        const { user, ll } = await applicantWithLLR();
        const testId = await bookTest(user, ll);
        await waitForEmails(1);
        mockSendMail.mockClear();

        await recordResult(testId, 'Failed', 35);
        await waitForEmails(1);
        expect(subjects()).toEqual(['Your driving test result: Failed']);
        expect(mockSendMail.mock.calls[0][0].text).toMatch(/book a retest/);

        mockSendMail.mockClear();
        await recordResult(testId, 'Failed', 36); // a correction to the score: no second email
        await sleep(500);
        expect(mockSendMail).not.toHaveBeenCalled();
    });

    test('an email that fails to send does not fail the request', async () => {
        process.env.NOTIFY_BY_EMAIL = '1';
        mockSendMail.mockRejectedValue(new Error('SMTP down'));
        const error = jest.spyOn(console, 'error').mockImplementation(() => {});

        const { user, ll, llrNo } = await applicantWithLLR();
        const testId = await bookTest(user, ll);
        const res = await recordResult(testId, 'Passed');

        expect(res.status).toBe(200);
        expect(await licensesFor(llrNo)).toHaveLength(1);
        await waitForEmails(3);
        expect(error).toHaveBeenCalled();
        error.mockRestore();
    });
});
