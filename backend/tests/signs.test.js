const http = require('http');
const { api, auth, createUser } = require('./helpers');

// Stands in for the Python app; each test sets what it answers
let service, answer, received, user;
beforeAll(async () => {
    user = await createUser();
    service = http.createServer((req, res) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
            received = { url: req.url, body: Buffer.concat(chunks).toString('latin1') };
            res.writeHead(answer.status || 200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(answer.body));
        });
    });
    await new Promise((resolve) => service.listen(0, '127.0.0.1', resolve));
    process.env.TRAFFIC_SIGN_URL = `http://127.0.0.1:${service.address().port}`;
});
afterAll(async () => {
    delete process.env.TRAFFIC_SIGN_URL;
    service.closeAllConnections();
    await new Promise((resolve) => service.close(resolve));
});
beforeEach(() => {
    received = null;
});

const send = (body = Buffer.from('photo-bytes'), type = 'image/jpeg') =>
    api().post('/api/recognize-sign').set(auth(user.token)).set('Content-Type', type).send(body);

test('requires login', async () => {
    expect((await api().post('/api/recognize-sign').set('Content-Type', 'image/png').send(Buffer.from('x'))).status).toBe(401);
});

test.each([
    ['COMPULSARY_KEEP_LEFT', 'Compulsory keep left'],
    ['U_TURN_PROHIBITED', 'U-turn prohibited'],
    ['SPEED_LIMIT_50', 'Speed limit 50'],
])('passes the photo on and names the sign: %s', async (label, name) => {
    answer = { body: { success: true, class: 1, label, confidence: 0.97 } };
    const res = await send();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ recognized: true, name, confidence: 0.97 });
    expect(received.url).toBe('/predict');
    expect(received.body).toContain('name="file"; filename="sign.jpg"');
    expect(received.body).toContain('photo-bytes');
});

test('no sign found is a normal answer', async () => {
    answer = { body: { success: false, message: 'No traffic sign detected in the uploaded image or confidence too low.' } };
    expect((await send()).body).toEqual({ recognized: false });
});

test('an unreadable photo is a 400 that does not repeat the service error', async () => {
    answer = { body: { success: false, message: "Error processing the image: cannot identify 'uploads/tmpabc.jpg'" } };
    const res = await send();
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('uploads');
});

test('refuses other file types, empty and oversized photos without asking the service', async () => {
    expect((await send(Buffer.from('GIF89a'), 'image/gif')).status).toBe(400);
    expect((await send(Buffer.alloc(0))).status).toBe(400);
    expect((await send(Buffer.alloc(5 * 1024 * 1024 + 1))).status).toBe(413);
    expect(received).toBeNull();
});

test('says so when the service is broken or not running', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    answer = { status: 500, body: {} };
    expect((await send()).status).toBe(503);

    const url = process.env.TRAFFIC_SIGN_URL;
    process.env.TRAFFIC_SIGN_URL = 'http://127.0.0.1:9'; // nothing listens here
    const res = await send();
    process.env.TRAFFIC_SIGN_URL = url;
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/not available right now/);
    console.error.mockRestore();
});
