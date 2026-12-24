// nodemailer is mocked: these tests never send real email
const mockSendMail = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: mockSendMail }) }));

const { api, query, createUser } = require('./helpers');

const forgot = (email) => api().post('/api/otp/forgot-password').send({ email });
const reset = (email, otp, newPassword = 'new-password-1') =>
    api().post('/api/otp/reset-password').send({ email, otp, newPassword });
const setOtp = (email, otp, minutesFromNow) =>
    query('UPDATE users SET otp = ?, otp_expiry = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE email = ?', [otp, minutesFromNow, email]);
const storedOtp = async (email) => (await query('SELECT otp FROM users WHERE email = ?', [email]))[0].otp;

beforeEach(() => {
    mockSendMail.mockReset();
    mockSendMail.mockResolvedValue({});
});

describe('POST /api/otp/forgot-password', () => {
    test('emails a 6-digit code that expires in about 10 minutes', async () => {
        const user = await createUser();
        const res = await forgot(user.email);

        expect(res.status).toBe(200);
        expect(mockSendMail).toHaveBeenCalledTimes(1);
        expect(mockSendMail.mock.calls[0][0].to).toBe(user.email);

        const [row] = await query(
            'SELECT otp, TIMESTAMPDIFF(SECOND, NOW(), otp_expiry) AS secondsLeft FROM users WHERE email = ?',
            [user.email]
        );
        expect(String(row.otp)).toMatch(/^\d{6}$/);
        expect(mockSendMail.mock.calls[0][0].text).toContain(String(row.otp));
        expect(row.secondsLeft).toBeGreaterThan(9 * 60);
        expect(row.secondsLeft).toBeLessThanOrEqual(10 * 60);
    });

    test('gives the same reply for an unknown email and sends nothing', async () => {
        const known = await createUser();
        const knownRes = await forgot(known.email);
        mockSendMail.mockClear();

        const unknownRes = await forgot('nobody@example.test');
        expect(unknownRes.status).toBe(200);
        expect(unknownRes.body).toEqual(knownRes.body);
        expect(mockSendMail).not.toHaveBeenCalled();
    });

    test('if the email fails to send, the code is cleared and the error is generic', async () => {
        const user = await createUser();
        mockSendMail.mockRejectedValue(new Error('535 bad SMTP credentials'));

        const res = await forgot(user.email);
        expect(res.status).toBe(500);
        expect(JSON.stringify(res.body)).not.toMatch(/SMTP|535/);
        expect(await storedOtp(user.email)).toBeNull();
    });
});

describe('POST /api/otp/reset-password', () => {
    test('a valid code resets the password and can only be used once', async () => {
        const user = await createUser();
        await setOtp(user.email, 123456, 10);

        expect((await reset(user.email, '123456')).status).toBe(200);
        expect(await storedOtp(user.email)).toBeNull();
        expect((await reset(user.email, '123456')).status).toBe(401);

        const login = await api().post('/api/auth/login').send({ email: user.email, password: 'new-password-1' });
        expect(login.status).toBe(200);
    });

    test('an expired code is rejected and cleared', async () => {
        const user = await createUser();
        await setOtp(user.email, 222222, -1);

        expect((await reset(user.email, '222222')).status).toBe(401);
        expect(await storedOtp(user.email)).toBeNull();
    });

    test('5 wrong guesses cancel the code', async () => {
        const user = await createUser();
        await setOtp(user.email, 333333, 10);

        for (let i = 0; i < 4; i++) expect((await reset(user.email, '000000')).status).toBe(401);
        expect(await storedOtp(user.email)).toBe(333333);

        expect((await reset(user.email, '000000')).status).toBe(401);
        expect(await storedOtp(user.email)).toBeNull();
    });
});
