// Emails reminding people that their license is about to expire.
//
// The API checks at startup and every few hours; `npm run send-reminders` runs one
// check by hand. Each reminder is recorded in expiry_reminders, so it is sent once
// however often this runs. Like all applicant emails, off unless NOTIFY_BY_EMAIL=1.
const db = require('./db');
const notifications = require('./notifications');

const REMIND_DAYS = [30, 7]; // days before expiry
const WINDOW_DAYS = Math.max(...REMIND_DAYS);
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/* Licenses expiring from today to WINDOW_DAYS ahead, leaving out any that no longer matter:
   rejected or revoked, replaced by one valid for longer, or an LLR whose test is passed. */
const findExpiring = async () => {
    const [rows] = await db.promise().query(
        `SELECT 'learner_license' AS entity, ll.ll_id AS id, ll.LLR_no AS number, ll.LLR_expiry_date AS expiry_date,
                DATEDIFF(ll.LLR_expiry_date, CURDATE()) AS daysLeft, ll.status, u.name, u.email
         FROM learner_licenses ll JOIN users u ON u.user_id = ll.user_id
         WHERE ll.status <> 'Rejected'
           AND ll.LLR_expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
           AND NOT EXISTS (SELECT 1 FROM driving_test dt WHERE dt.learner_id = ll.ll_id AND dt.status = 'Passed')
           AND NOT EXISTS (SELECT 1 FROM driving_licenses dl WHERE dl.llr_no = ll.LLR_no)
           AND NOT EXISTS (SELECT 1 FROM learner_licenses newer WHERE newer.user_id = ll.user_id
                           AND newer.status <> 'Rejected' AND newer.LLR_expiry_date > ll.LLR_expiry_date)
         UNION ALL
         SELECT 'driving_license', dl.dl_id, dl.driving_license_no, dl.expiry_date,
                DATEDIFF(dl.expiry_date, CURDATE()), dl.status, u.name, u.email
         FROM driving_licenses dl JOIN users u ON u.user_id = dl.user_id
         WHERE dl.status = 'Active'
           AND dl.expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
           AND NOT EXISTS (SELECT 1 FROM driving_licenses newer WHERE newer.user_id = dl.user_id
                           AND newer.status = 'Active' AND newer.expiry_date > dl.expiry_date)`,
        [WINDOW_DAYS, WINDOW_DAYS]
    );
    return rows;
};

/* Send every reminder that is due and not sent yet. If the server was off on the exact
   day, the reminder goes out late rather than never. Returns { sent, failed }, or
   { off: true } when email is off (nothing is recorded, so turning it on later works). */
const sendDueReminders = async () => {
    if (!notifications.enabled()) return { off: true, sent: 0, failed: 0 };

    let sent = 0;
    let failed = 0;
    for (const license of await findExpiring()) {
        const stage = Math.min(...REMIND_DAYS.filter((d) => license.daysLeft <= d));
        const claim = [license.entity, license.id, license.expiry_date, stage];

        // Claim it first: if two checks overlap, only one gets to send
        const [{ affectedRows }] = await db.promise().query(
            'INSERT IGNORE INTO expiry_reminders (entity, entity_id, expiry_date, days_before) VALUES (?, ?, ?, ?)',
            claim
        );
        if (!affectedRows) continue;

        if (await notifications.licenseExpiring(license)) {
            sent++;
        } else {
            failed++;
            // Not sent: give the claim up so the next check tries again
            await db.promise().query(
                'DELETE FROM expiry_reminders WHERE entity = ? AND entity_id = ? AND expiry_date = ? AND days_before = ?',
                claim
            );
        }
    }
    return { sent, failed };
};

const check = async () => {
    try {
        const { off, sent, failed } = await sendDueReminders();
        if (off) return;
        if (sent || failed) console.log(`[reminders] ${sent} sent, ${failed} failed`);
    } catch (err) {
        console.error(`[reminders] ${err.message}`);
    }
};

/* Called once by app.js when the server starts */
const startReminders = () => {
    check();
    return setInterval(check, CHECK_EVERY_MS);
};

module.exports = { REMIND_DAYS, WINDOW_DAYS, findExpiring, sendDueReminders, startReminders };
