const { api, auth, query, createUser, createLearnerLicense } = require('./helpers');
const { makeCode } = require('../licenseCode');

let user;
const issue = async (user_id, { status = 'Active', expires = 'DATE_ADD(CURDATE(), INTERVAL 20 YEAR)' } = {}) => {
    const driving_license_no = `DL${process.pid}${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    const [{ LLR_no }] = await query('SELECT LLR_no FROM learner_licenses WHERE ll_id = ?', [await createLearnerLicense(user_id)]);
    const { insertId } = await query(
        `INSERT INTO driving_licenses (user_id, driving_license_no, contact_no, state, llr_no, status, issue_date, expiry_date)
         VALUES (?, ?, '9876543210', 'Karnataka', ?, ?, CURDATE(), ${expires})`,
        [user_id, driving_license_no, LLR_no, status]
    );
    return { dl_id: insertId, driving_license_no, LLR_no };
};
const mine = (who = user) => api().get('/api/my-license').set(auth(who.token));
const verify = (code) => api().get(`/api/verify-license/${encodeURIComponent(code)}`);

beforeEach(async () => {
    user = await createUser();
});

test('the holder gets their license, and anyone can check its code without logging in', async () => {
    const license = await issue(user.user_id);
    const own = await mine();
    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({ driving_license_no: license.driving_license_no, name: 'Test User', validity: 'Valid' });

    const checked = await verify(own.body.code);
    expect(checked.status).toBe(200);
    expect(checked.headers['cache-control']).toBe('no-store');
    expect(Object.keys(checked.body).sort()).toEqual(
        ['checked_at', 'driving_license_no', 'expiry_date', 'issue_date', 'name', 'state', 'validity']);
    expect(JSON.stringify(checked.body)).not.toMatch(new RegExp(`9876543210|${license.LLR_no}|example\\.test`));
});

test('only applicants have a digital license, and only once one is issued', async () => {
    expect((await api().get('/api/my-license')).status).toBe(401);
    expect((await mine(await createUser({ role: 'Staff' }))).status).toBe(403);
    expect((await mine()).status).toBe(404);
});

test('the newest license is shown', async () => {
    await issue(user.user_id);
    const newest = await issue(user.user_id);
    expect((await mine()).body.driving_license_no).toBe(newest.driving_license_no);
});

test('a license past its date is expired even if still marked Active, but is good on its last day', async () => {
    const past = await issue(user.user_id, { expires: 'DATE_SUB(CURDATE(), INTERVAL 1 DAY)' });
    const today = await issue(user.user_id, { expires: 'CURDATE()' });
    const open = await issue(user.user_id, { expires: 'NULL' });
    expect((await verify(makeCode(past))).body.validity).toBe('Expired');
    expect((await verify(makeCode(today))).body.validity).toBe('Valid');
    expect((await verify(makeCode(open))).body).toMatchObject({ validity: 'Valid', expiry_date: null });
});

test('revoking a license shows on the next scan of the same code', async () => {
    const license = await issue(user.user_id);
    const code = makeCode(license);
    await query("UPDATE driving_licenses SET status = 'Revoked' WHERE dl_id = ?", [license.dl_id]);
    expect((await verify(code)).body.validity).toBe('Revoked');
});

test('made-up, altered and outdated codes are all refused with the same answer', async () => {
    const a = await issue(user.user_id);
    const b = await issue(user.user_id);
    const signature = makeCode(a).slice(String(a.dl_id).length);
    const flipped = makeCode(a).slice(0, -1) + (makeCode(a).endsWith('A') ? 'B' : 'A');
    const outdated = makeCode(b);
    await query("UPDATE driving_licenses SET driving_license_no = 'CORRECTED' WHERE dl_id = ?", [b.dl_id]);

    const answers = [];
    for (const code of [String(a.dl_id), `${b.dl_id}${signature}`, flipped, outdated, `999999999${signature}`, "1' OR '1'='1"]) {
        const res = await verify(code);
        expect(res.status).toBe(404);
        answers.push(res.body.message);
    }
    expect(new Set(answers).size).toBe(1);
});
