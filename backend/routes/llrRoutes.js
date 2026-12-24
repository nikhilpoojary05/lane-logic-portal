const express = require('express');
const audit = require('../audit');
const { list } = require('../utils/paged');
const sendError = require('../utils/sendError');
const { requireAuth, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createLlrRules, updateLlrRules } = require('../validators');
const crypto = require('crypto');
const router = express.Router();

router.get('/learner_license', requireAuth, requireRole('Admin'), async (req, res) => {
    try {
        res.json(await list(req.query, {
            columns: `ll.ll_id, ll.user_id, u.name AS username, ll.application_date, ll.status, ll.LLR_no, ll.LLR_issue_date,
                      ll.LLR_expiry_date, ll.RTO_name, ll.State, ll.Email, ll.contact_no`,
            from: 'learner_licenses ll LEFT JOIN users u ON u.user_id = ll.user_id',
            key: 'll.ll_id',
            sort: {
                ll_id: 'll.ll_id', username: 'u.name', status: 'll.status', application_date: 'll.application_date', LLR_no: 'll.LLR_no',
                LLR_issue_date: 'll.LLR_issue_date', LLR_expiry_date: 'll.LLR_expiry_date', RTO_name: 'll.RTO_name', State: 'll.State',
                Email: 'll.Email', contact_no: 'll.contact_no',
            },
            search: ['u.name', 'll.status', 'll.LLR_no', 'll.RTO_name', 'll.State', 'll.Email', 'll.contact_no'],
        }));
    } catch (err) {
        sendError(res, err);
    }
});

/* LLR numbers are assigned here, not by the browser: 'KA' + 6 random digits,
   retried if one is already taken (LLR_no is UNIQUE). */
const MAX_NUMBER_ATTEMPTS = 5;
const newLlrNumber = () => `KA${crypto.randomInt(100000, 1000000)}`;
const isDuplicateLlrNo = (err) => err.code === 'ER_DUP_ENTRY' && /LLR_no/i.test(err.sqlMessage || '');

router.post('/learner_license', requireAuth, requireRole('Admin', 'User'), validate(...createLlrRules), async (req, res) => {
    let { user_id, status, LLR_issue_date, LLR_expiry_date, RTO_name, State, Email, contact_no } = req.body;

    // Applicants can only apply for themselves, and always start as Pending
    if (req.user.role === 'User') {
        user_id = req.user.user_id;
        status = 'Pending';
    }

    for (let attempt = 1; attempt <= MAX_NUMBER_ATTEMPTS; attempt++) {
        const LLR_no = newLlrNumber();
        try {
            const llId = await audit.create(req.user, 'learner_license', {
                user_id, status: status || 'Pending', LLR_no, LLR_issue_date, LLR_expiry_date, RTO_name, State, Email, contact_no: contact_no || null,
            });
            return res.json({ message: 'Learner license record added successfully', llId, LLR_no });
        } catch (err) {
            if (isDuplicateLlrNo(err) && attempt < MAX_NUMBER_ATTEMPTS) continue;
            return sendError(res, err);
        }
    }
});

/* Dates arrive as DD/MM/YYYY; the validators convert them to YYYY-MM-DD */
router.put('/learner_license/:id', requireAuth, requireRole('Admin'), validate(...updateLlrRules), async (req, res) => {
    const { user_id, status, LLR_no, LLR_issue_date, LLR_expiry_date, RTO_name, State, Email, contact_no } = req.body;
    const values = { user_id, status: status || 'Pending', LLR_no, LLR_issue_date, LLR_expiry_date, RTO_name, State, Email };
    if (contact_no) values.contact_no = contact_no; // left out: keep the number on file

    try {
        const found = await audit.update(req.user, 'learner_license', req.params.id, values);
        if (!found) return res.status(404).json({ error: 'Learner license record not found' });
        res.json({ message: 'Learner license record updated successfully' });
    } catch (err) {
        sendError(res, err);
    }
});

router.delete('/learner_license/:id', requireAuth, requireRole('Admin'), async (req, res) => {
    try {
        const found = await audit.remove(req.user, 'learner_license', req.params.id);
        if (!found) return res.status(404).json({ error: 'Learner license record not found' });
        res.json({ message: 'Learner license record deleted successfully' });
    } catch (err) {
        sendError(res, err);
    }
});

module.exports = router;
