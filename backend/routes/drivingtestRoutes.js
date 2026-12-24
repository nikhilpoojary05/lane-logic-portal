const express = require('express');
const db = require('../db');
const audit = require('../audit');
const { list } = require('../utils/paged');
const sendError = require('../utils/sendError');
const { requireAuth, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { scheduleTestRules, testResultRules } = require('../validators');
const { SLOT_TIMES, SLOT_CAPACITY, bookableDates } = require('../booking');
const { issueLicenseForPassedTest } = require('../licensing');
const notifications = require('../notifications');
const { formatDate } = require('../utils/dates');
const router = express.Router();

/* This learner license (ll_id) if it belongs to this user, otherwise undefined */
const findOwnLearnerLicense = async (learnerId, userId) => {
    const [[row]] = await db.promise().query(
        'SELECT ll_id, status FROM learner_licenses WHERE ll_id = ? AND user_id = ?',
        [learnerId, userId]
    );
    return row;
};

/* How a driving test is named in the audit log */
const testLabel = async (conn, learnerId, testDate) => {
    const [[ll]] = await conn.query('SELECT LLR_no FROM learner_licenses WHERE ll_id = ?', [learnerId]);
    return `Test on ${formatDate(testDate)} for LLR ${ll?.LLR_no}`;
};

// Bookings take this MySQL named lock so the checks and the insert below run one
// request at a time. (Row locks with FOR UPDATE deadlock under concurrent bookings.)
const BOOKING_LOCK = 'driving_test_booking';
const LOCK_WAIT_SECONDS = 10;

router.post('/scheduleTest', requireAuth, requireRole('User'), validate(...scheduleTestRules), async (req, res) => {
    const { learner_id, test_date, test_time } = req.body;

    let conn;
    let locked = false;
    let booked = false;
    try {
        const llr = await findOwnLearnerLicense(learner_id, req.user.user_id);
        if (!llr) {
            return res.status(403).json({ error: 'You can only schedule tests for your own learner license' });
        }
        if (llr.status !== 'Approved') {
            const error = llr.status === 'Rejected'
                ? "Your learner's license was rejected, so you can't book a driving test."
                : "Your learner's license is waiting for approval. You can book a driving test once it is approved.";
            return res.status(403).json({ error });
        }

        conn = await db.promise().getConnection();
        const [[{ got }]] = await conn.query('SELECT GET_LOCK(?, ?) AS got', [BOOKING_LOCK, LOCK_WAIT_SECONDS]);
        if (got !== 1) {
            return res.status(503).json({ error: 'Booking is busy right now. Please try again.' });
        }
        locked = true;

        const [[pending]] = await conn.query(
            "SELECT COUNT(*) AS n FROM driving_test WHERE learner_id = ? AND status = 'Scheduled'",
            [learner_id]
        );
        if (pending.n > 0) {
            return res.status(409).json({ error: 'You already have a test scheduled. Wait for its result before booking another.' });
        }

        const [[taken]] = await conn.query(
            "SELECT COUNT(*) AS n FROM driving_test WHERE test_date = ? AND test_time = ? AND status = 'Scheduled'",
            [test_date, test_time]
        );
        if (taken.n >= SLOT_CAPACITY) {
            return res.status(409).json({ error: 'That time slot is already booked. Please choose another.' });
        }

        await conn.beginTransaction();
        const [{ insertId }] = await conn.query(
            "INSERT INTO driving_test (learner_id, test_date, test_time, status) VALUES (?, ?, ?, 'Scheduled')",
            [learner_id, test_date, test_time]
        );
        await audit.record(conn, req.user, {
            action: 'created',
            entity: 'driving_test',
            id: insertId,
            label: await testLabel(conn, learner_id, test_date),
        });
        await conn.commit(); // before the lock is released, so the next booking sees this one
        res.send({ message: 'Test scheduled successfully!' });
        booked = true;
    } catch (err) {
        if (conn) await conn.rollback().catch(() => {});
        sendError(res, err);
    } finally {
        if (conn) {
            if (locked) await conn.query('SELECT RELEASE_LOCK(?)', [BOOKING_LOCK]).catch(() => {});
            conn.release();
        }
    }

    // After the lock is released: confirm the booking to the applicant
    if (booked) await notifications.testBooked(learner_id, { test_date, test_time });
});

/* Every bookable date with each hourly slot marked free or full.
   Only counts are used, so this never reveals who booked a slot. */
router.get('/test-slots', requireAuth, async (req, res) => {
    const dates = bookableDates();
    try {
        const [rows] = await db.promise().query(
            `SELECT DATE_FORMAT(test_date, '%Y-%m-%d') AS d, TIME_FORMAT(test_time, '%H:%i') AS t, COUNT(*) AS n
             FROM driving_test
             WHERE status = 'Scheduled' AND test_date BETWEEN ? AND ?
             GROUP BY test_date, test_time`,
            [dates[0], dates[dates.length - 1]]
        );
        const booked = new Map(rows.map((r) => [`${r.d} ${r.t}`, r.n]));

        res.json({
            capacity: SLOT_CAPACITY,
            days: dates.map((date) => ({
                date,
                slots: SLOT_TIMES.map((time) => ({
                    time,
                    available: (booked.get(`${date} ${time}`) || 0) < SLOT_CAPACITY,
                })),
            })),
        });
    } catch (err) {
        sendError(res, err);
    }
});

/* The logged-in user's progress: latest learner license, its driving tests
   (newest first) and their driving license. Dates are plain 'YYYY-MM-DD'. */
router.get('/my-applications', requireAuth, requireRole('User'), async (req, res) => {
    const userId = req.user.user_id;
    try {
        const [[learnerLicense = null]] = await db.promise().query(
            `SELECT ll_id, LLR_no, status, RTO_name, State,
                    DATE_FORMAT(application_date, '%Y-%m-%d') AS application_date,
                    DATE_FORMAT(LLR_issue_date, '%Y-%m-%d') AS issue_date,
                    DATE_FORMAT(LLR_expiry_date, '%Y-%m-%d') AS expiry_date
             FROM learner_licenses WHERE user_id = ?
             ORDER BY application_date DESC, ll_id DESC LIMIT 1`,
            [userId]
        );

        const [tests] = learnerLicense
            ? await db.promise().query(
                `SELECT test_id, status, score, remarks,
                        DATE_FORMAT(test_date, '%Y-%m-%d') AS test_date,
                        TIME_FORMAT(test_time, '%H:%i') AS test_time
                 FROM driving_test WHERE learner_id = ?
                 ORDER BY test_date DESC, test_time DESC, test_id DESC`,
                [learnerLicense.ll_id]
            )
            : [[]];

        const [[drivingLicense = null]] = await db.promise().query(
            `SELECT dl_id, driving_license_no, status,
                    DATE_FORMAT(issue_date, '%Y-%m-%d') AS issue_date,
                    DATE_FORMAT(expiry_date, '%Y-%m-%d') AS expiry_date
             FROM driving_licenses WHERE user_id = ?
             ORDER BY issue_date DESC, dl_id DESC LIMIT 1`,
            [userId]
        );

        res.json({ learnerLicense, tests, drivingLicense });
    } catch (err) {
        sendError(res, err);
    }
});

router.get('/driving_test', requireAuth, requireRole('Admin', 'Staff'), async (req, res) => {
    try {
        res.json(await list(req.query, {
            columns: 'dt.*, ll.LLR_no, u.name AS username',
            from: `driving_test dt LEFT JOIN learner_licenses ll ON ll.ll_id = dt.learner_id
                   LEFT JOIN users u ON u.user_id = ll.user_id`,
            key: 'dt.test_id',
            sort: {
                test_id: 'dt.test_id', username: 'u.name', LLR_no: 'll.LLR_no', test_date: 'dt.test_date', test_time: 'dt.test_time',
                status: 'dt.status', score: 'dt.score', remarks: 'dt.remarks',
            },
            search: ['u.name', 'll.LLR_no', 'dt.status', 'dt.remarks'],
        }));
    } catch (err) {
        sendError(res, err);
    }
});

/* The logged-in user's name, email and learner license id (if any).
   Any ?user_id= query param is ignored; the id comes from the login token. */
router.get("/user-details", requireAuth, (req, res) => {
    const query = `
      SELECT u.name, u.email, ll.ll_id 
      FROM users u 
      LEFT JOIN learner_licenses ll ON u.user_id = ll.user_id 
      WHERE u.user_id = ?
    `;
  
    db.query(query, [req.user.user_id], (err, result) => {
      if (err) return sendError(res, err);
      if (result.length === 0) return res.status(404).json({ message: "User not found" });
  
      res.json(result[0]); // Send user details with LLR ID (if available)
    });
});
  

/* Record a result. Marking a test Passed issues the driving license in the same
   transaction (see licensing.js); the applicant is emailed once it commits. */
router.post('/updateTestResult', requireAuth, requireRole('Admin', 'Staff'), validate(...testResultRules), async (req, res) => {
    const { test_id, rto_officer_id, score, status, remarks } = req.body;

    let conn;
    let outcome;
    try {
        conn = await db.promise().getConnection();
        await conn.beginTransaction();

        const [[before]] = await conn.query(
            `SELECT learner_id, rto_officer_id, score, status, remarks, test_date, test_date > CURDATE() AS in_future
             FROM driving_test WHERE test_id = ? FOR UPDATE`,
            [test_id]
        );
        if (!before) {
            await conn.rollback();
            return res.status(404).json({ error: 'Driving test not found' });
        }
        // A result (and with a pass, a license) only once the test has taken place
        if (status !== 'Scheduled' && before.in_future) {
            await conn.rollback();
            const message = `This test is on ${formatDate(before.test_date)}; its result can be recorded from that day.`;
            return res.status(400).json({ success: false, error: message, message });
        }

        await conn.query(
            'UPDATE driving_test SET rto_officer_id=?, score=?, status=?, remarks=? WHERE test_id=?',
            [rto_officer_id, score, status, remarks, test_id]
        );
        const changes = audit.diff(before, { rto_officer_id, score, status, remarks });
        if (Object.keys(changes).length) {
            await audit.record(conn, req.user, {
                action: 'updated',
                entity: 'driving_test',
                id: test_id,
                label: await testLabel(conn, before.learner_id, before.test_date),
                details: { changes },
            });
        }
        const license = status === 'Passed' ? await issueLicenseForPassedTest(conn, test_id) : null;
        if (license?.issued) {
            await audit.record(conn, req.user, {
                action: 'created',
                entity: 'driving_license',
                id: license.license.dl_id,
                label: license.license.driving_license_no,
                details: { note: 'Issued automatically when the test was marked Passed' },
            });
        }
        await conn.commit();

        outcome = { learnerId: before.learner_id, statusChanged: before.status !== status, license };
        res.send({ message: 'Test result updated successfully!', license });
    } catch (err) {
        if (conn) await conn.rollback().catch(() => {});
        return sendError(res, err);
    } finally {
        if (conn) conn.release();
    }

    // After the response: tell the applicant (never fails the request)
    if (outcome.statusChanged) await notifications.testResult(outcome.learnerId, { status, score });
    if (outcome.license?.issued) await notifications.licenseIssued(outcome.learnerId, outcome.license.license);
});

/* Staff/Admin can view any learner's results; a User only their own */
router.get('/getTestResults/:learner_id', requireAuth, async (req, res) => {
    const { learner_id } = req.params;
    try {
        if (req.user.role === 'User' && !(await findOwnLearnerLicense(learner_id, req.user.user_id))) {
            return res.status(403).json({ error: 'You can only view your own test results' });
        }

        const [result] = await db.promise().query(`SELECT * FROM driving_test WHERE learner_id = ?`, [learner_id]);
        res.send(result);
    } catch (err) {
        sendError(res, err);
    }
});

module.exports = router;