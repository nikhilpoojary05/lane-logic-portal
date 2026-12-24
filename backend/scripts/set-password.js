// Set a user's password (stored as a bcrypt hash), e.g. for the seed accounts.
// Usage: npm run set-password -- <email> <new-password>
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mysql = require('mysql2/promise');
const { hashPassword, MIN_LENGTH } = require('../utils/passwords');

const [email, password] = process.argv.slice(2);

if (!email || !password) {
    console.error('Usage: npm run set-password -- <email> <new-password>');
    process.exit(2);
}
if (password.length < MIN_LENGTH) {
    console.error(`Password must be at least ${MIN_LENGTH} characters.`);
    process.exit(2);
}

(async () => {
    const db = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
    });
    try {
        const [result] = await db.query('UPDATE users SET password = ? WHERE email = ?', [await hashPassword(password), email]);
        if (result.affectedRows === 0) {
            console.error(`No user with email ${email}.`);
            process.exitCode = 1;
        } else {
            console.log(`Password updated for ${email}${result.affectedRows > 1 ? ` (${result.affectedRows} accounts share this email)` : ''}.`);
        }
    } finally {
        await db.end();
    }
})().catch((err) => {
    console.error('Failed:', err.message);
    process.exit(1);
});
