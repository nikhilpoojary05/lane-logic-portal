// Admin-only reporting: dashboard figures, CSV exports and the audit log. Mounted at /api/admin.
const express = require('express');
const db = require('../db');
const audit = require('../audit');
const reminders = require('../reminders');
const notifications = require('../notifications');
const sendError = require('../utils/sendError');
const { requireAuth, requireRole } = require('../middleware/auth');
const { toCsv } = require('../utils/csv');
const { localIsoDate } = require('../utils/dates');

const router = express.Router();
router.use(requireAuth, requireRole('Admin')); // safe here: this router has its own /api/admin prefix

const UPCOMING_DAYS = 14;    // the "tests per day" chart
const RESULTS_WINDOW = 90;   // pass rate looks back this many days
const STALE_PENDING_DAYS = 14;

const q = async (sql, params = []) => (await db.promise().query(sql, params))[0];

router.get('/stats', async (req, res) => {
    try {
        const [roles, llrStatus, upcoming, results, [licenses], passedWithoutLicense, [stale], expiring] = await Promise.all([
            q('SELECT role, COUNT(*) AS n FROM users GROUP BY role'),
            q('SELECT status, COUNT(*) AS n FROM learner_licenses GROUP BY status'),
            q(
                `SELECT test_date AS date, COUNT(*) AS n FROM driving_test
                 WHERE status = 'Scheduled' AND test_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
                 GROUP BY test_date`,
                [UPCOMING_DAYS - 1]
            ),
            q(
                `SELECT status, COUNT(*) AS n FROM driving_test
                 WHERE status IN ('Passed', 'Failed') AND test_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
                 GROUP BY status`,
                [RESULTS_WINDOW]
            ),
            q(
                `SELECT SUM(status = 'Active') AS active,
                        SUM(issue_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)) AS issued30Days
                 FROM driving_licenses`
            ),
            // Passed applicants whose LLR has no driving license yet (usually an older
            // LLR without a contact number, which can't be licensed automatically)
            q(
                `SELECT dt.test_id, u.name, u.email, ll.LLR_no, dt.test_date, ll.contact_no IS NULL AS missingContact
                 FROM driving_test dt
                 JOIN learner_licenses ll ON ll.ll_id = dt.learner_id
                 JOIN users u ON u.user_id = ll.user_id
                 WHERE dt.status = 'Passed'
                   AND NOT EXISTS (SELECT 1 FROM driving_licenses dl WHERE dl.llr_no = ll.LLR_no)
                 ORDER BY dt.test_date`
            ),
            q(
                `SELECT COUNT(*) AS n FROM learner_licenses
                 WHERE status = 'Pending' AND application_date < DATE_SUB(NOW(), INTERVAL ? DAY)`,
                [STALE_PENDING_DAYS]
            ),
            reminders.findExpiring(),
        ]);

        const countBy = (rows, key, keys) => Object.fromEntries(keys.map((k) => [k, Number(rows.find((r) => r[key] === k)?.n || 0)]));
        const resultCounts = countBy(results, 'status', ['Passed', 'Failed']);
        const decided = resultCounts.Passed + resultCounts.Failed;
        const perDay = new Map(upcoming.map((r) => [r.date, Number(r.n)]));

        res.json({
            users: countBy(roles, 'role', ['User', 'Staff', 'Admin']),
            learnerLicenses: countBy(llrStatus, 'status', ['Pending', 'Approved', 'Rejected']),
            tests: {
                upcomingByDay: Array.from({ length: UPCOMING_DAYS }, (_, i) => {
                    const date = localIsoDate({ days: i });
                    return { date, count: perDay.get(date) || 0 };
                }),
                results: { ...resultCounts, windowDays: RESULTS_WINDOW },
                passRate: decided ? resultCounts.Passed / decided : null,
            },
            licenses: { active: Number(licenses.active || 0), issued30Days: Number(licenses.issued30Days || 0) },
            attention: {
                passedWithoutLicense: passedWithoutLicense.map((r) => ({ ...r, missingContact: Boolean(r.missingContact) })),
                stalePending: { count: Number(stale.n), olderThanDays: STALE_PENDING_DAYS },
                expiring: {
                    learnerLicenses: expiring.filter((e) => e.entity === 'learner_license').length,
                    drivingLicenses: expiring.filter((e) => e.entity === 'driving_license').length,
                    withinDays: reminders.WINDOW_DAYS,
                    remindersOn: notifications.enabled(),
                },
            },
        });
    } catch (err) {
        sendError(res, err);
    }
});

/* CSV exports. Columns are listed explicitly so nothing sensitive (password hashes,
   reset codes) can leak into a file. Timestamps are formatted in SQL as local time
   (as JS Dates they would export in UTC). */
const EXPORTS = {
    users: {
        sql: "SELECT user_id, name, email, role, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at FROM users ORDER BY user_id",
        columns: [['user_id', 'User ID'], ['name', 'Name'], ['email', 'Email'], ['role', 'Role'], ['created_at', 'Registered']],
    },
    'learner-licenses': {
        sql: `SELECT ll.ll_id, ll.LLR_no, u.name, ll.Email, ll.contact_no, ll.status, DATE_FORMAT(ll.application_date, '%Y-%m-%d %H:%i') AS application_date,
                     ll.LLR_issue_date, ll.LLR_expiry_date, ll.RTO_name, ll.State
              FROM learner_licenses ll LEFT JOIN users u ON u.user_id = ll.user_id ORDER BY ll.ll_id`,
        columns: [['ll_id', 'ID'], ['LLR_no', 'LLR number'], ['name', 'Applicant'], ['Email', 'Email'], ['contact_no', 'Contact number'],
            ['status', 'Status'], ['application_date', 'Applied'], ['LLR_issue_date', 'Issued'], ['LLR_expiry_date', 'Expires'],
            ['RTO_name', 'RTO'], ['State', 'State']],
    },
    'driving-licenses': {
        sql: `SELECT dl.dl_id, dl.driving_license_no, u.name, dl.contact_no, dl.state, dl.llr_no, dl.status, dl.issue_date, dl.expiry_date
              FROM driving_licenses dl LEFT JOIN users u ON u.user_id = dl.user_id ORDER BY dl.dl_id`,
        columns: [['dl_id', 'ID'], ['driving_license_no', 'License number'], ['name', 'Holder'], ['contact_no', 'Contact number'],
            ['state', 'State'], ['llr_no', 'LLR number'], ['status', 'Status'], ['issue_date', 'Issued'], ['expiry_date', 'Expires']],
    },
    'driving-tests': {
        sql: `SELECT dt.test_id, u.name, ll.LLR_no, dt.test_date, TIME_FORMAT(dt.test_time, '%H:%i') AS test_time,
                     dt.status, dt.score, officer.name AS officer, dt.remarks
              FROM driving_test dt
              LEFT JOIN learner_licenses ll ON ll.ll_id = dt.learner_id
              LEFT JOIN users u ON u.user_id = ll.user_id
              LEFT JOIN users officer ON officer.user_id = dt.rto_officer_id
              ORDER BY dt.test_date, dt.test_time`,
        columns: [['test_id', 'Test ID'], ['name', 'Applicant'], ['LLR_no', 'LLR number'], ['test_date', 'Date'], ['test_time', 'Time'],
            ['status', 'Status'], ['score', 'Score'], ['officer', 'RTO officer'], ['remarks', 'Remarks']],
    },
};

router.get('/export/:dataset', async (req, res) => {
    const spec = EXPORTS[req.params.dataset];
    if (!spec) return res.status(404).json({ success: false, error: 'Unknown export', message: 'Unknown export' });
    try {
        const rows = await q(spec.sql);
        const csv = toCsv(spec.columns.map(([key, header]) => ({ key, header })), rows);
        // Logged before sending: personal data shouldn't leave without a trace
        await audit.inTransaction((conn) => audit.record(conn, req.user, {
            action: 'exported', entity: 'export', label: `${req.params.dataset} (${rows.length} rows)`,
        }));
        const filename = `lane-logic-${req.params.dataset}-${localIsoDate()}.csv`;
        res.set({
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${filename}"`,
            'Cache-Control': 'no-store', // personal data: don't leave copies in caches
        });
        res.send(csv);
    } catch (err) {
        sendError(res, err);
    }
});

/* The audit log, newest first. ?entity= and ?action= filter it; ?before=<id> gets the
   next page (ids only grow, so new entries never shift a page). There is deliberately
   no route to edit or delete entries. */
const PAGE_SIZE = 50;

router.get('/audit-log', async (req, res) => {
    const { entity, action, before } = req.query;
    const bad = (message) => res.status(400).json({ success: false, error: message, message });
    if (entity && !Object.keys(audit.ENTITIES).includes(entity)) return bad('Unknown record type');
    if (action && !audit.ACTIONS.includes(action)) return bad('Unknown action');
    if (before && !/^[1-9][0-9]{0,9}$/.test(before)) return bad('Invalid page');

    const where = [];
    const params = [];
    for (const [condition, value] of [['entity = ?', entity], ['action = ?', action], ['id < ?', before]]) {
        if (value) {
            where.push(condition);
            params.push(value);
        }
    }

    try {
        const rows = await q(
            `SELECT id, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s') AS at, actor_id, actor_name, actor_email, actor_role,
                    action, entity, entity_id, label, details
             FROM audit_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
             ORDER BY id DESC LIMIT ?`,
            [...params, PAGE_SIZE + 1] // one extra tells us whether there is another page
        );
        const page = rows.slice(0, PAGE_SIZE);
        res.json({
            entries: page.map((r) => ({ ...r, details: r.details && JSON.parse(r.details) })),
            nextBefore: rows.length > PAGE_SIZE ? page[page.length - 1].id : null,
        });
    } catch (err) {
        sendError(res, err);
    }
});

module.exports = router;
