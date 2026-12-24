const { api, auth, query, createUser, createLearnerLicense } = require('./helpers');

let admin, staff, user;
const tag = `Pg${Date.now()}`;
beforeAll(async () => {
    admin = await createUser({ role: 'Admin' });
    staff = await createUser({ role: 'Staff' });
    user = await createUser();
    await query(`UPDATE users SET name = ? WHERE user_id = ?`, [`${tag} owner`, user.user_id]);
    const row = (i) => [user.user_id, `${tag}-${String(i).padStart(2, '0')}`, i % 2 ? 'Omni' : 'Alto', 'Four Wheeler', '123456', i === 7 ? '100%_x' : 'White'];
    await query('INSERT INTO vehicles (owner_id, vehicle_number, model, vehicle_type, chassis_number, color) VALUES ?', [Array.from({ length: 30 }, (_, i) => row(i))]);
});

const get = (path, params) => api().get(path).query(params).set(auth(admin.token));
const numbers = (res) => res.body.rows.map((r) => r.vehicle_number);

test('without ?page the whole table is a plain array, as before', async () => {
    const res = await get('/api/vehicles');
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(30);
});

test('pages cover every match once, even when sorting by a column full of ties', async () => {
    const seen = [];
    for (let page = 0; page < 4; page++) {
        const res = await get('/api/vehicles', { page, pageSize: 10, q: tag, sort: 'model' });
        expect(res.body.total).toBe(30);
        expect(res.body.rows).toHaveLength(page < 3 ? 10 : 0);
        seen.push(...numbers(res));
    }
    expect(new Set(seen).size).toBe(30);
});

test('sorts both ways', async () => {
    const first = async (dir) => numbers(await get('/api/vehicles', { page: 0, pageSize: 1, q: tag, sort: 'vehicle_number', dir }))[0];
    expect(await first('asc')).toBe(`${tag}-00`);
    expect(await first('desc')).toBe(`${tag}-29`);
});

test('searches any text column, ignoring case, with % and _ as ordinary characters', async () => {
    expect((await get('/api/vehicles', { page: 0, q: `${tag} OWNER`.toLowerCase() })).body.total).toBe(30); // owner's name
    expect(numbers(await get('/api/vehicles', { page: 0, q: '100%_x' }))).toEqual([`${tag}-07`]);
    expect((await get('/api/vehicles', { page: 0, q: 'nothing matches this' })).body).toEqual({ rows: [], total: 0 });
});

test('bad parameters fall back to safe ones', async () => {
    const res = await get('/api/vehicles', { page: '-1', pageSize: '5000', sort: 'model; DROP TABLE users', dir: 'sideways', q: "' OR 1=1 --" });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
    expect((await get('/api/vehicles', { page: 0, sort: 'constructor' })).status).toBe(200);
    expect((await get('/api/vehicles', { page: 0, pageSize: '0' })).body.rows).toHaveLength(1);
    await query('INSERT INTO vehicles (owner_id, vehicle_number, chassis_number) VALUES ?', [Array.from({ length: 90 }, (_, i) => [user.user_id, `X${tag}${i}`, '1'])]);
    expect((await get('/api/vehicles', { page: 0, pageSize: '5000' })).body.rows).toHaveLength(100);
});

test.each([
    ['/api/auth/users', ['user_id', 'name', 'email', 'role']],
    ['/api/learner_license', ['ll_id', 'username', 'status', 'application_date', 'LLR_no', 'LLR_issue_date', 'LLR_expiry_date', 'RTO_name', 'State', 'Email', 'contact_no']],
    ['/api/driving_license', ['dl_id', 'username', 'driving_license_no', 'contact_no', 'state', 'llr_no', 'status', 'issue_date', 'expiry_date']],
    ['/api/vehicles', ['vehicle_id', 'owner_name', 'vehicle_number', 'model', 'vehicle_type', 'color', 'chassis_number']],
    ['/api/driving_test', ['test_id', 'username', 'LLR_no', 'test_date', 'test_time', 'status', 'score', 'remarks']],
])('%s pages, and sorts by every column its table shows', async (path, fields) => {
    const ll = await createLearnerLicense(user.user_id);
    await query("INSERT INTO driving_test (learner_id, test_date, test_time, status) VALUES (?, CURDATE(), '09:00', 'Failed')", [ll]);
    await query(
        `INSERT INTO driving_licenses (user_id, driving_license_no, contact_no, state, llr_no)
         SELECT user_id, CONCAT('DL', LLR_no), '9000000005', 'Karnataka', LLR_no FROM learner_licenses WHERE ll_id = ?`,
        [ll]
    );
    for (const sort of fields) {
        const res = await get(path, { page: 0, pageSize: 5, sort, dir: 'desc' });
        expect(res.status).toBe(200);
        expect(res.body.rows[0]).toHaveProperty(sort);
        const values = res.body.rows.map((r) => r[sort]);
        if (values.every((v) => typeof v === 'number')) expect(values).toEqual([...values].sort((a, b) => b - a));
    }
    expect((await get(path, { page: 0, q: tag })).body.total).toBeGreaterThan(0); // finds by person's name
    expect(JSON.stringify((await get(path, { page: 0 })).body)).not.toMatch(/\$2[aby]\$|"otp"|"password"/);
});

test('paging does not open a table to anyone new', async () => {
    expect((await api().get('/api/vehicles?page=0').set(auth(user.token))).status).toBe(403);
    expect((await api().get('/api/learner_license?page=0').set(auth(staff.token))).status).toBe(403);
});
