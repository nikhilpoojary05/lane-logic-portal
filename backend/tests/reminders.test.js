jest.mock('../mailer', () => ({ sendMail: jest.fn() }));

const { api, auth, query, createUser, createLearnerLicense } = require('./helpers');
const { sendMail } = require('../mailer');
const { sendDueReminders } = require('../reminders');

beforeEach(async () => {
    process.env.NOTIFY_BY_EMAIL = '1';
    // Licenses other test files created would be picked up too
    await query('UPDATE learner_licenses SET LLR_expiry_date = DATE_ADD(CURDATE(), INTERVAL 1 YEAR)');
    await query('UPDATE driving_licenses SET expiry_date = DATE_ADD(CURDATE(), INTERVAL 1 YEAR)');
    sendMail.mockReset().mockResolvedValue();
});
afterAll(() => {
    delete process.env.NOTIFY_BY_EMAIL;
});

const expireLlr = (ll, days) => query('UPDATE learner_licenses SET LLR_expiry_date = DATE_ADD(CURDATE(), INTERVAL ? DAY) WHERE ll_id = ?', [days, ll]);
const expireDl = (dl, days) => query('UPDATE driving_licenses SET expiry_date = DATE_ADD(CURDATE(), INTERVAL ? DAY) WHERE dl_id = ?', [days, dl]);

const withLlr = async (days) => {
    const user = await createUser();
    const ll = await createLearnerLicense(user.user_id);
    await expireLlr(ll, days);
    return { ...user, ll };
};
const withDl = async (days, status = 'Active') => {
    const user = await withLlr(200);
    const { insertId } = await query(
        `INSERT INTO driving_licenses (user_id, driving_license_no, contact_no, state, llr_no, expiry_date, status)
         SELECT user_id, CONCAT('DL', LLR_no), '9000000004', 'Karnataka', LLR_no, DATE_ADD(CURDATE(), INTERVAL ? DAY), ?
         FROM learner_licenses WHERE ll_id = ?`,
        [days, status, user.ll]
    );
    return { ...user, dl: insertId };
};
const mailsTo = (user) => sendMail.mock.calls.map(([m]) => m).filter((m) => m.to === user.email);

test('learner and driving licenses each get their own message', async () => {
    const learner = await withLlr(20);
    const driver = await withDl(5);
    expect(await sendDueReminders()).toEqual({ sent: 2, failed: 0 });

    const [toLearner] = mailsTo(learner);
    expect(toLearner.subject).toBe("Your learner's license expires in 20 days");
    expect(toLearner.text).toContain('Take your driving test before then');
    const [toDriver] = mailsTo(driver);
    expect(toDriver.subject).toBe('Your driving license expires in 5 days');
    expect(toDriver.text).toContain('Contact your RTO to renew');
});

test('a learner license still waiting for approval is not told to book a test', async () => {
    const user = await withLlr(20);
    await query("UPDATE learner_licenses SET status = 'Pending' WHERE ll_id = ?", [user.ll]);
    await sendDueReminders();
    expect(mailsTo(user)[0].text).toContain('still waiting for approval');
    expect(mailsTo(user)[0].text).not.toContain('you can book one');
});

test.each([[31, 0], [30, 1], [8, 1], [7, 1], [1, 1], [0, 1], [-1, 0]])('%i days before expiry: %i reminder(s)', async (days, expected) => {
    const user = await withDl(days);
    await sendDueReminders();
    expect(mailsTo(user)).toHaveLength(expected);
});

test('one email at 30 days and one at 7, however often it runs; a renewal starts over', async () => {
    const user = await withDl(30);
    await sendDueReminders();
    await sendDueReminders();
    await expireSameDate(user.dl, 29);
    expect(mailsTo(user)).toHaveLength(1);

    await expireSameDate(user.dl, 7);
    await sendDueReminders();
    expect(mailsTo(user)).toHaveLength(2);

    await expireDl(user.dl, 28); // renewed: a new expiry date
    await sendDueReminders();
    expect(mailsTo(user)).toHaveLength(3);
});

/* As if time had passed: the license and its reminders move closer to expiry together */
const expireSameDate = async (dl, days) => {
    await expireDl(dl, days);
    await query("UPDATE expiry_reminders SET expiry_date = DATE_ADD(CURDATE(), INTERVAL ? DAY) WHERE entity = 'driving_license' AND entity_id = ?", [days, dl]);
    await sendDueReminders();
};

test('two checks at the same moment send only one email', async () => {
    const user = await withDl(10);
    await Promise.all([sendDueReminders(), sendDueReminders()]);
    expect(mailsTo(user)).toHaveLength(1);
});

test('a failed email is tried again next time', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const user = await withDl(10);
    sendMail.mockRejectedValueOnce(new Error('SMTP down'));
    expect(await sendDueReminders()).toEqual({ sent: 0, failed: 1 });
    expect(await sendDueReminders()).toEqual({ sent: 1, failed: 0 });
    expect(mailsTo(user)).toHaveLength(2); // two attempts, one delivered
    console.error.mockRestore();
});

test('with email off nothing is sent or recorded, so turning it on later still works', async () => {
    const user = await withDl(10);
    delete process.env.NOTIFY_BY_EMAIL;
    expect(await sendDueReminders()).toMatchObject({ off: true });
    expect(sendMail).not.toHaveBeenCalled();
    process.env.NOTIFY_BY_EMAIL = '1';
    await sendDueReminders();
    expect(mailsTo(user)).toHaveLength(1);
});

test('no reminder when the license no longer matters', async () => {
    const revoked = await withDl(10, 'Revoked');

    const rejected = await withLlr(10);
    await query("UPDATE learner_licenses SET status = 'Rejected' WHERE ll_id = ?", [rejected.ll]);

    const passed = await withLlr(10);
    await query("INSERT INTO driving_test (learner_id, test_date, test_time, status) VALUES (?, CURDATE(), '09:00', 'Passed')", [passed.ll]);

    const licensed = await withDl(300);
    await expireLlr(licensed.ll, 10);

    const reapplied = await withLlr(10);
    await createLearnerLicense(reapplied.user_id); // valid 6 months

    await sendDueReminders();
    for (const user of [revoked, rejected, passed, licensed, reapplied]) expect(mailsTo(user)).toHaveLength(0);
});

test('the admin dashboard counts what is expiring and says whether reminders are on', async () => {
    const admin = await createUser({ role: 'Admin' });
    await withLlr(10);
    await withDl(10);
    await withDl(20);
    const { body } = await api().get('/api/admin/stats').set(auth(admin.token));
    expect(body.attention.expiring).toEqual({ learnerLicenses: 1, drivingLicenses: 2, withinDays: 30, remindersOn: true });
});
