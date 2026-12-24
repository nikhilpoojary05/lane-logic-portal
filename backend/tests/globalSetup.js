// Runs once before all test files: rebuild the test database from traffic_sign.sql.
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { testDb } = require('./testDb');

module.exports = async () => {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        multipleStatements: true,
    });

    try {
        await conn.query(`DROP DATABASE IF EXISTS \`${testDb}\``);
        await conn.query(`CREATE DATABASE \`${testDb}\``);
        await conn.query(`USE \`${testDb}\``);
        await conn.query(fs.readFileSync(path.join(__dirname, '..', '..', 'traffic_sign.sql'), 'utf8'));
    } finally {
        await conn.end();
    }
};
