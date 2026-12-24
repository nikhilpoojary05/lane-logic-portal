// One-time migration: replace plain-text passwords in `users` with bcrypt hashes.
// Safe to re-run: already-hashed passwords are skipped.
// Usage: npm run hash-passwords
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mysql = require('mysql2/promise');
const { hashPassword, isHashed } = require('../utils/passwords');

(async () => {
    const db = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
    });

    try {
        const [users] = await db.query('SELECT user_id, password FROM users');
        const plain = users.filter((u) => !isHashed(u.password));

        for (const u of plain) {
            await db.query('UPDATE users SET password = ? WHERE user_id = ?', [
                await hashPassword(u.password),
                u.user_id,
            ]);
        }

        console.log(`Hashed ${plain.length} password(s); ${users.length - plain.length} were already hashed.`);
    } finally {
        await db.end();
    }
})().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
