// Apply every migrations/*.sql file, in name order, to the database in backend/.env.
// Each migration must be safe to run more than once, so this can always be re-run.
// Usage: npm run migrate
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const dir = path.join(__dirname, '..', '..', 'migrations');

(async () => {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const db = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        multipleStatements: true,
    });
    try {
        for (const file of files) {
            await db.query(fs.readFileSync(path.join(dir, file), 'utf8'));
            console.log(`applied ${file}`);
        }
        console.log(`Database ${process.env.DB_NAME} is up to date (${files.length} migration(s)).`);
    } finally {
        await db.end();
    }
})().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
