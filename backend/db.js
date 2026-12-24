const mysql = require('mysql2');
const dotenv = require('dotenv');
dotenv.config();

// A pool hands each query a healthy connection and replaces dropped ones,
// so a MySQL restart or idle timeout no longer takes the API down.
const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // DATE columns are calendar days, not moments: return them as 'YYYY-MM-DD'.
  // As JS Dates they turned into UTC timestamps in JSON (27 Feb at IST midnight
  // became "2025-02-26T18:30:00Z"), a day early for any reader outside IST.
  dateStrings: ['DATE'],
  connectionLimit: 10,
  waitForConnections: true,
  enableKeepAlive: true,
});

// Report connectivity at startup without crashing; queries retry on their own
db.getConnection((err, conn) => {
  if (err) {
    console.error(`MySQL not reachable yet (${err.code}); requests will fail until it is.`);
    return;
  }
  console.log('Connected to MySQL');
  conn.release();
});

module.exports = db;
