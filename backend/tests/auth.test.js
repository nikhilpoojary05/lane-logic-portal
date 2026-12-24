const { api, auth, query, createUser } = require('./helpers');

const isBcrypt = (value) => /^\$2[aby]\$\d{2}\$/.test(value);

describe('POST /api/auth/register', () => {
    const email = `register-${Date.now()}@example.test`;

    test('creates a User with a hashed password, ignoring a requested role', async () => {
        const res = await api()
            .post('/api/auth/register')
            .send({ name: 'New Person', email, password: 'secret123', role: 'Admin' });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);

        const [row] = await query('SELECT role, password FROM users WHERE email = ?', [email]);
        expect(row.role).toBe('User');
        expect(isBcrypt(row.password)).toBe(true);
    });

    test('rejects a duplicate email', async () => {
        const res = await api().post('/api/auth/register').send({ name: 'Again', email, password: 'secret123' });
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Email already exists');
    });

    test('rejects missing fields and short passwords', async () => {
        expect((await api().post('/api/auth/register').send({ email: 'a@example.test' })).status).toBe(400);
        expect(
            (await api().post('/api/auth/register').send({ name: 'x', email: 'b@example.test', password: '123' })).status
        ).toBe(400);
    });
});

describe('POST /api/auth/login', () => {
    let user;
    beforeAll(async () => {
        user = await createUser({ role: 'Staff' });
    });

    test('returns a token and role for correct credentials', async () => {
        const res = await api().post('/api/auth/login').send({ email: user.email, password: user.password });

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ success: true, user_id: user.user_id, role: 'Staff' });
        expect(typeof res.body.token).toBe('string');
        expect(res.body).not.toHaveProperty('password');
    });

    test('rejects a wrong password and an unknown email the same way', async () => {
        const wrong = await api().post('/api/auth/login').send({ email: user.email, password: 'nope' });
        const unknown = await api().post('/api/auth/login').send({ email: 'ghost@example.test', password: 'nope' });

        expect(wrong.status).toBe(401);
        expect(unknown.status).toBe(401);
        expect(wrong.body).toEqual(unknown.body);
    });

    test('the returned token works on protected routes', async () => {
        const { body } = await api().post('/api/auth/login').send({ email: user.email, password: user.password });
        const me = await api().get('/api/auth/me').set(auth(body.token));

        expect(me.status).toBe(200);
        expect(me.body).toMatchObject({ user_id: user.user_id, email: user.email, role: 'Staff' });
    });
});

describe('token checks', () => {
    test('missing, malformed and forged tokens are rejected with 401', async () => {
        expect((await api().get('/api/auth/me')).status).toBe(401);
        expect((await api().get('/api/auth/me').set('Authorization', 'Token abc')).status).toBe(401);
        expect((await api().get('/api/auth/me').set(auth('abc.def.ghi'))).status).toBe(401);
    });
});

describe('POST /api/auth/change-password', () => {
    let user;
    beforeEach(async () => {
        user = await createUser();
    });

    const change = (token, body) => api().post('/api/auth/change-password').set(auth(token)).send(body);

    test('changes the password when the current one is correct', async () => {
        const res = await change(user.token, { currentPassword: user.password, newPassword: 'brand-new-pass' });
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);

        const [row] = await query('SELECT password FROM users WHERE user_id = ?', [user.user_id]);
        expect(isBcrypt(row.password)).toBe(true);

        const oldLogin = await api().post('/api/auth/login').send({ email: user.email, password: user.password });
        const newLogin = await api().post('/api/auth/login').send({ email: user.email, password: 'brand-new-pass' });
        expect(oldLogin.status).toBe(401);
        expect(newLogin.status).toBe(200);
    });

    test('a wrong current password is a 400 (not 401, which the frontend treats as logged out)', async () => {
        const res = await change(user.token, { currentPassword: 'wrong', newPassword: 'brand-new-pass' });
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Current password is incorrect');
    });

    test('rejects short or missing passwords', async () => {
        expect((await change(user.token, { currentPassword: user.password, newPassword: '123' })).status).toBe(400);
        expect((await change(user.token, { newPassword: 'brand-new-pass' })).status).toBe(400);
    });

    test('only changes the password of the logged-in user, whatever user_id is sent', async () => {
        const other = await createUser();
        const res = await change(user.token, {
            user_id: other.user_id,
            currentPassword: user.password,
            newPassword: 'brand-new-pass'
        });
        expect(res.status).toBe(200);

        const otherLogin = await api().post('/api/auth/login').send({ email: other.email, password: other.password });
        expect(otherLogin.status).toBe(200);
    });

    test('requires login', async () => {
        const res = await api().post('/api/auth/change-password').send({ currentPassword: 'a', newPassword: 'bbbbbb' });
        expect(res.status).toBe(401);
    });
});

describe('login rate limit', () => {
    test('blocks an IP after 10 attempts in 15 minutes', async () => {
        let status;
        for (let i = 0; i < 12; i++) {
            status = (await api().post('/api/auth/login').send({ email: 'ghost@example.test', password: 'x' })).status;
        }
        expect(status).toBe(429);
    });
});
