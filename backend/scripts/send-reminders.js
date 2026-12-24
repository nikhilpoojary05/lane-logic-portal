// Send any license expiry reminders that are due, once. The API also does this by
// itself while it runs; use this to check by hand or from a scheduler.
// Usage: npm run send-reminders
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const db = require('../db');
const { findExpiring, sendDueReminders, WINDOW_DAYS } = require('../reminders');

(async () => {
    const expiring = await findExpiring();
    console.log(`${expiring.length} license(s) expire within ${WINDOW_DAYS} days.`);
    const { off, sent, failed } = await sendDueReminders();
    if (off) console.log('Email is off (NOTIFY_BY_EMAIL is not 1), so no reminders were sent.');
    else console.log(`${sent} reminder(s) sent, ${failed} failed.`);
    if (failed) process.exitCode = 1;
})()
    .catch((err) => {
        console.error('Could not send reminders:', err.message);
        process.exitCode = 1;
    })
    .finally(() => db.end());
