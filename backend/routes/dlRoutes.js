const express = require('express');
const db = require('../db');
const audit = require('../audit');
const { list } = require('../utils/paged');
const sendError = require('../utils/sendError');
const { requireAuth, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { dlRules } = require('../validators');
const router = express.Router();

router.get('/driving_license', requireAuth, requireRole('Admin'), async (req, res) => {
    try {
        res.json(await list(req.query, {
            columns: `dl.dl_id, dl.user_id, u.name AS username, dl.driving_license_no, dl.contact_no, dl.state, dl.llr_no,
                      dl.issue_date, dl.expiry_date, dl.status`,
            from: 'driving_licenses dl LEFT JOIN users u ON u.user_id = dl.user_id',
            key: 'dl.dl_id',
            sort: {
                dl_id: 'dl.dl_id', username: 'u.name', driving_license_no: 'dl.driving_license_no', contact_no: 'dl.contact_no',
                state: 'dl.state', llr_no: 'dl.llr_no', status: 'dl.status', issue_date: 'dl.issue_date', expiry_date: 'dl.expiry_date',
            },
            search: ['u.name', 'dl.driving_license_no', 'dl.contact_no', 'dl.state', 'dl.llr_no', 'dl.status'],
        }));
    } catch (err) {
        sendError(res, err);
    }
});

const licenseValues = ({ user_id, driving_license_no, contact_no, state, llr_no, expiry_date, status }) => ({
    user_id, driving_license_no, contact_no, state, llr_no, expiry_date: expiry_date || null, status: status || 'Active',
});

router.post('/driving_license', requireAuth, requireRole('Admin'), validate(...dlRules), async (req, res) => {
    try {
        const dlId = await audit.create(req.user, 'driving_license', licenseValues(req.body));
        res.json({ message: 'Driving license record added successfully', dlId });
    } catch (err) {
        sendError(res, err);
    }
});

router.put('/driving_license/:id', requireAuth, requireRole('Admin'), validate(...dlRules), async (req, res) => {
    try {
        const found = await audit.update(req.user, 'driving_license', req.params.id, licenseValues(req.body));
        if (!found) return res.status(404).json({ error: 'Driving license record not found' });
        res.json({ message: 'Driving license record updated successfully' });
    } catch (err) {
        sendError(res, err);
    }
});

router.delete('/driving_license/:id', requireAuth, requireRole('Admin'), async (req, res) => {
    try {
        const found = await audit.remove(req.user, 'driving_license', req.params.id);
        if (!found) return res.status(404).json({ error: 'Driving license record not found' });
        res.json({ message: 'Driving license record deleted successfully' });
    } catch (err) {
        sendError(res, err);
    }
});

router.get('/llr/:value', requireAuth, requireRole('Admin'), async (req, res) => {
    const { value } = req.params;
    try {
        const sql = `SELECT * FROM learner_licenses WHERE LLR_no = ?`;
        const [results] = await db.promise().query(sql, [value]);
        if (results.length === 0) {
            return res.status(404).json({ error: 'LLR record not found' });
        }
        res.json(results[0]);
    } catch (err) {
        sendError(res, err);
    }
});

module.exports = router;
