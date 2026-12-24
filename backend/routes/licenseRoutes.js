const express = require('express');
const db = require('../db');
const sendError = require('../utils/sendError');
const { localIsoDate } = require('../utils/dates');
const { requireAuth, requireRole } = require('../middleware/auth');
const { verifyLimiter } = require('../middleware/rateLimits');
const { makeCode, claimedId, isGenuine } = require('../licenseCode');
const router = express.Router();

const findLicense = async (where, value) => {
    const [[license]] = await db.promise().query(
        `SELECT dl.dl_id, dl.driving_license_no, dl.state, dl.status, u.name,
                DATE_FORMAT(dl.issue_date, '%Y-%m-%d') AS issue_date,
                DATE_FORMAT(dl.expiry_date, '%Y-%m-%d') AS expiry_date
         FROM driving_licenses dl LEFT JOIN users u ON u.user_id = dl.user_id
         WHERE ${where} = ? ORDER BY dl.issue_date DESC, dl.dl_id DESC LIMIT 1`,
        [value]
    );
    return license;
};

/* What a digital license shows. Contact details and the LLR number are left out:
   anyone who scans the QR sees this. */
const publicView = ({ driving_license_no, name, state, issue_date, expiry_date, status }) => {
    let validity = status; // Active | Expired | Revoked
    // Admins don't have to mark a license Expired by hand for it to have run out
    if (status === 'Active') validity = expiry_date && expiry_date < localIsoDate() ? 'Expired' : 'Valid';
    return { driving_license_no, name, state, issue_date, expiry_date, validity };
};

/* The logged-in applicant's newest license, with the code for its QR */
router.get('/my-license', requireAuth, requireRole('User'), async (req, res) => {
    try {
        const license = await findLicense('dl.user_id', req.user.user_id);
        if (!license) {
            const message = 'You don\'t have a driving license yet.';
            return res.status(404).json({ success: false, error: message, message });
        }
        res.json({ ...publicView(license), code: makeCode(license) });
    } catch (err) {
        sendError(res, err);
    }
});

/* Public: whoever scans the QR (police, an employer, a rental desk) has no account */
router.get('/verify-license/:code', verifyLimiter, async (req, res) => {
    const { code } = req.params;
    try {
        const id = claimedId(code);
        const license = id && await findLicense('dl.dl_id', id);
        // The same answer for a bad signature and a deleted license, so it reveals nothing
        if (!license || !isGenuine(code, license)) {
            const message = 'This code does not match any license issued here.';
            return res.status(404).json({ success: false, error: message, message });
        }
        res.set('Cache-Control', 'no-store'); // a license can be revoked at any moment
        res.json({ ...publicView(license), checked_at: new Date().toISOString() });
    } catch (err) {
        sendError(res, err);
    }
});

module.exports = router;
