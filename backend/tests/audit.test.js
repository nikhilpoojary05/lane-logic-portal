jest.mock('../mailer', () => ({ sendMail: jest.fn().mockResolvedValue() }));

const { api, auth, query, createUser, createLearnerLicense, futureSlot, testTaken } = require('./helpers');

let admin, staff, user;
beforeAll(async () => {
    admin = await createUser({ role: 'Admin' });
    staff = await createUser({ role: 'Staff' });
    user = await createUser();
});

/* Every entry about one record, oldest first */
const entries = async (entity, id) =>
    (await query('SELECT * FROM audit_log WHERE entity = ? AND entity_id = ? ORDER BY id', [entity, id])).map((e) => ({
        ...e,
        details: e.details && JSON.parse(e.details),
    }));
const latestId = async () => (await query('SELECT COALESCE(MAX(id), 0) AS id FROM audit_log'))[0].id;
const unique = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}`;

const vehicle = (owner_id) => ({
    owner_id, vehicle_number: `KA${unique().slice(-8)}`, model: 'Omni', vehicle_type: 'Four Wheeler', chassis_number: '123456', color: 'White',
});
const addVehicle = async (as, owner_id) => {
    const v = vehicle(owner_id);
    expect((await api().post('/api/vehicles').set(auth(as.token)).send(v)).status).toBe(200);
    const [{ vehicle_id }] = await query('SELECT vehicle_id FROM vehicles WHERE vehicle_number = ?', [v.vehicle_number]);
    return { ...v, vehicle_id };
};

describe('what gets recorded', () => {
    test('a vehicle: created, updated with old and new values, deleted', async () => {
        const v = await addVehicle(staff, user.user_id);
        await api().put(`/api/vehicles/${v.vehicle_id}`).set(auth(admin.token)).send({ ...v, color: 'Black' });
        await api().delete(`/api/vehicles/${v.vehicle_id}`).set(auth(admin.token));

        const log = await entries('vehicle', v.vehicle_id);
        expect(log.map((e) => [e.action, e.actor_id, e.actor_role])).toEqual([
            ['created', staff.user_id, 'Staff'],
            ['updated', admin.user_id, 'Admin'],
            ['deleted', admin.user_id, 'Admin'],
        ]);
        expect(log[1].details).toEqual({ changes: { color: ['White', 'Black'] } });
        expect(log.every((e) => e.label === v.vehicle_number)).toBe(true);
    });

    test('saving without changing anything adds no entry', async () => {
        const v = await addVehicle(staff, user.user_id);
        expect((await api().put(`/api/vehicles/${v.vehicle_id}`).set(auth(staff.token)).send(v)).status).toBe(200);
        expect(await entries('vehicle', v.vehicle_id)).toHaveLength(1);
    });

    test('changes that are refused or fail add no entry', async () => {
        const v = await addVehicle(staff, user.user_id);
        const before = await latestId();
        expect((await api().post('/api/vehicles').set(auth(staff.token)).send(v)).status).toBe(409); // duplicate number
        expect((await api().delete(`/api/vehicles/${v.vehicle_id}`).set(auth(user.token))).status).toBe(403);
        for (const path of ['/api/vehicles/99999999', '/api/auth/users/99999999', '/api/driving_license/99999999', '/api/learner_license/99999999']) {
            expect((await api().delete(path).set(auth(admin.token))).status).toBe(404);
        }
        expect(await latestId()).toBe(before);
    });

    test('a change is undone if its entry cannot be written', async () => {
        const v = await addVehicle(staff, user.user_id);
        jest.spyOn(console, 'error').mockImplementation(() => {});
        await query('RENAME TABLE audit_log TO audit_log_hidden');
        try {
            const res = await api().delete(`/api/vehicles/${v.vehicle_id}`).set(auth(admin.token));
            expect(res.status).toBe(500);
        } finally {
            await query('RENAME TABLE audit_log_hidden TO audit_log');
            console.error.mockRestore();
        }
        expect(await query('SELECT 1 FROM vehicles WHERE vehicle_id = ?', [v.vehicle_id])).toHaveLength(1);
    });

    test('a role change, and what a user deletion took with it', async () => {
        const target = await createUser();
        const ll = await createLearnerLicense(target.user_id);
        await query("INSERT INTO driving_test (learner_id, test_date, test_time, status) VALUES (?, CURDATE(), '09:00', 'Failed')", [ll]);
        await addVehicle(staff, target.user_id);

        const body = { name: 'Test User', email: target.email, role: 'Staff' };
        await api().put(`/api/auth/users/${target.user_id}`).set(auth(admin.token)).send(body);
        await api().delete(`/api/auth/users/${target.user_id}`).set(auth(admin.token));

        const [updated, deleted] = await entries('user', target.user_id);
        expect(updated.details).toEqual({ changes: { role: ['User', 'Staff'] } });
        expect(deleted).toMatchObject({ action: 'deleted', label: `Test User (${target.email})` });
        expect(deleted.details).toEqual({ alsoDeleted: { learner_license: 1, driving_test: 1, vehicle: 1 } });
    });

    test('entries outlive the account that made them', async () => {
        const gone = await createUser({ role: 'Admin' });
        const v = await addVehicle(gone, user.user_id);
        await api().delete(`/api/auth/users/${gone.user_id}`).set(auth(gone.token)); // deletes itself
        const [entry] = await entries('vehicle', v.vehicle_id);
        expect(entry).toMatchObject({ actor_name: 'Test Admin', actor_email: gone.email, actor_role: 'Admin' });
        expect((await entries('user', gone.user_id))[0]).toMatchObject({ action: 'deleted', actor_email: gone.email });
    });

    test('registering, and an admin creating an account with a role', async () => {
        const mine = `reg-${unique()}@example.test`;
        const theirs = `new-${unique()}@example.test`;
        await api().post('/api/auth/register').send({ name: 'Self Made', email: mine, password: 'password123' });
        await api().post('/api/auth/users').set(auth(admin.token)).send({ name: 'New Staff', email: theirs, password: 'password123', role: 'Staff' });

        const id = async (email) => (await query('SELECT user_id FROM users WHERE email = ?', [email]))[0].user_id;
        const myId = await id(mine);
        expect((await entries('user', myId))[0]).toMatchObject({ action: 'created', actor_id: myId, details: { changes: { role: [null, 'User'] } } });
        expect((await entries('user', await id(theirs)))[0]).toMatchObject({ actor_id: admin.user_id, details: { changes: { role: [null, 'Staff'] } } });
    });

    test('password changes and resets, without the password, its hash or the code', async () => {
        const target = await createUser();
        await api().post('/api/auth/change-password').set(auth(target.token)).send({ currentPassword: target.password, newPassword: 'brand-new-pass1' });
        await query('UPDATE users SET otp = 246810, otp_expiry = DATE_ADD(NOW(), INTERVAL 5 MINUTE) WHERE user_id = ?', [target.user_id]);
        const res = await api().post('/api/otp/reset-password').send({ email: target.email, otp: '246810', newPassword: 'brand-new-pass2' });
        expect(res.status).toBe(200);

        const log = await entries('user', target.user_id);
        expect(log.map((e) => [e.action, e.actor_id])).toEqual([['password_changed', target.user_id], ['password_reset', target.user_id]]);

        const everything = JSON.stringify(await query('SELECT * FROM audit_log'));
        expect(everything).not.toMatch(/\$2[aby]\$|brand-new-pass|password123|246810/);
    });

    test('a booking by the applicant, then the result and the license it issued by the officer', async () => {
        const applicant = await createUser();
        const ll = await createLearnerLicense(applicant.user_id, { contact_no: '9000000003' });
        const slot = await futureSlot();
        await api().post('/api/scheduleTest').set(auth(applicant.token)).send({ learner_id: ll, ...slot });
        const [{ test_id }] = await query('SELECT test_id FROM driving_test WHERE learner_id = ?', [ll]);
        await testTaken(test_id);
        const res = await api().post('/api/updateTestResult').set(auth(staff.token))
            .send({ test_id, rto_officer_id: staff.user_id, score: 88, status: 'Passed', remarks: 'Good' });
        expect(res.body.license.issued).toBe(true);

        const [booked, result] = await entries('driving_test', test_id);
        expect(booked).toMatchObject({ action: 'created', actor_id: applicant.user_id });
        expect(booked.label).toMatch(/^Test on .* for LLR T/);
        expect(result).toMatchObject({ action: 'updated', actor_id: staff.user_id });
        expect(result.details.changes).toMatchObject({ status: ['Scheduled', 'Passed'], score: [null, 88], remarks: [null, 'Good'] });
        const [issued] = await entries('driving_license', res.body.license.license.dl_id);
        expect(issued).toMatchObject({ action: 'created', actor_id: staff.user_id, details: { note: expect.stringMatching(/automatically/) } });
    });

    test('CSV exports', async () => {
        const before = await latestId();
        await api().get('/api/admin/export/driving-tests').set(auth(admin.token));
        const [entry] = await query('SELECT * FROM audit_log WHERE id > ?', [before]);
        expect(entry).toMatchObject({ action: 'exported', entity: 'export', actor_id: admin.user_id });
        expect(entry.label).toMatch(/^driving-tests \(\d+ rows\)$/);
    });
});

describe('GET /api/admin/audit-log', () => {
    const get = (qs = '', as = admin) => api().get(`/api/admin/audit-log${qs}`).set(auth(as.token));

    test('is for Admins only, and entries cannot be edited or deleted', async () => {
        expect((await api().get('/api/admin/audit-log')).status).toBe(401);
        expect((await get('', staff)).status).toBe(403);
        expect((await get('', user)).status).toBe(403);
        for (const method of ['post', 'put', 'delete']) {
            expect((await api()[method]('/api/admin/audit-log/1').set(auth(admin.token))).status).toBe(404);
        }
    });

    test('newest first, filtered by record type and action', async () => {
        const v = await addVehicle(staff, user.user_id);
        const { body } = await get('?entity=vehicle&action=created');
        expect(body.entries[0]).toMatchObject({ entity: 'vehicle', entity_id: v.vehicle_id, actor_name: 'Test Staff' });
        expect(body.entries[0].at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
        expect(body.entries.every((e) => e.entity === 'vehicle' && e.action === 'created')).toBe(true);
    });

    test('pages through every entry once', async () => {
        await query(`INSERT INTO audit_log (action, entity, label) VALUES ${Array(120).fill("('exported', 'export', 'filler')").join(',')}`);
        const [{ n }] = await query("SELECT COUNT(*) AS n FROM audit_log WHERE entity = 'export'");
        const seen = [];
        let before = '';
        do {
            const { body } = await get(`?entity=export${before && `&before=${before}`}`);
            seen.push(...body.entries.map((e) => e.id));
            before = body.nextBefore;
        } while (before);
        expect(seen).toHaveLength(n);
        expect(new Set(seen).size).toBe(n);
    });

    test.each(['?entity=passwords', '?action=hacked', '?before=1%20OR%201=1', '?before=0', '?entity=user&entity=vehicle'])('rejects %s', async (qs) => {
        expect((await get(qs)).status).toBe(400);
    });
});
