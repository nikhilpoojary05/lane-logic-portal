const { api, auth, createUser } = require('./helpers');

const ALL = ['Admin', 'Staff', 'User'];
const NONE = 99999; // id that doesn't exist, so allowed PUT/DELETE calls change nothing

// [method, path, roles allowed]
const ROUTES = [
    ['get', '/api/auth/me', ALL],
    ['post', '/api/auth/change-password', ALL],
    ['get', '/api/auth/users', ['Admin', 'Staff']],
    ['get', '/api/auth/users/rto', ['Admin', 'Staff']],
    ['post', '/api/auth/users', ['Admin']],
    ['put', `/api/auth/users/${NONE}`, ['Admin']],
    ['delete', `/api/auth/users/${NONE}`, ['Admin']],

    ['get', '/api/learner_license', ['Admin']],
    ['post', '/api/learner_license', ['Admin', 'User']],
    ['put', `/api/learner_license/${NONE}`, ['Admin']],
    ['delete', `/api/learner_license/${NONE}`, ['Admin']],

    ['get', '/api/driving_license', ['Admin']],
    ['post', '/api/driving_license', ['Admin']],
    ['put', `/api/driving_license/${NONE}`, ['Admin']],
    ['delete', `/api/driving_license/${NONE}`, ['Admin']],
    ['get', '/api/llr/NOPE', ['Admin']],

    ['get', '/api/vehicles', ['Admin', 'Staff']],
    ['post', '/api/vehicles', ['Admin', 'Staff']],
    ['put', `/api/vehicles/${NONE}`, ['Admin', 'Staff']],
    ['delete', `/api/vehicles/${NONE}`, ['Admin', 'Staff']],

    ['post', '/api/scheduleTest', ['User']],
    ['get', '/api/driving_test', ['Admin', 'Staff']],
    ['get', '/api/user-details', ALL],
    ['get', '/api/test-slots', ALL],
    ['get', '/api/my-applications', ['User']],
    ['post', '/api/updateTestResult', ['Admin', 'Staff']],
    ['get', `/api/getTestResults/${NONE}`, ['Admin', 'Staff']], // a User only sees their own; see ownership tests
];

const tokens = {};
beforeAll(async () => {
    for (const role of ALL) tokens[role] = (await createUser({ role })).token;
});

describe.each(ROUTES)('%s %s', (method, path, allowed) => {
    // Invalid body: allowed roles get validation/DB errors, never a real write
    const send = (req) => (method === 'get' || method === 'delete' ? req : req.send({ role: 'Nope' }));

    test('401 without a token', async () => {
        expect((await send(api()[method](path))).status).toBe(401);
    });

    test.each(ALL)('%s', async (role) => {
        const res = await send(api()[method](path).set(auth(tokens[role])));
        if (allowed.includes(role)) {
            expect([401, 403]).not.toContain(res.status);
        } else {
            expect(res.status).toBe(403);
        }
    });
});
