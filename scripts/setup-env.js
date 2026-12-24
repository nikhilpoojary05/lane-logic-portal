// Create backend/.env from .env.example (with a fresh JWT_SECRET) if it doesn't exist.
// Never touches an existing .env.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const backend = path.join(__dirname, '..', 'backend');
const envFile = path.join(backend, '.env');

if (fs.existsSync(envFile)) {
    console.log('backend/.env already exists; leaving it alone.');
} else {
    const example = fs.readFileSync(path.join(backend, '.env.example'), 'utf8');
    const secret = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(envFile, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`));
    console.log('Created backend/.env. Fill in DB_PASSWORD, EMAIL and EMAIL_PASSWORD.');
}
