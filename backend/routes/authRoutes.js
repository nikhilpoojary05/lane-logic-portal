const express = require('express');
const db = require('../db');
const audit = require('../audit');
const { list } = require('../utils/paged');
const sendError = require('../utils/sendError');
const { hashPassword, verifyPassword, DUMMY_HASH } = require('../utils/passwords');
const { signToken, requireAuth, requireRole } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimits');
const validate = require('../middleware/validate');
const {
    registerRules, createUserRules, updateUserRules, changePasswordRules
} = require('../validators');
const router = express.Router();


/* Insert a user (with a hashed password) if the email isn't taken. Input is already validated. */
const createUser = async (res, actor, { name, email, password, role }) => {
    try {
        const [existing] = await db.promise().query('SELECT user_id FROM users WHERE email = ?', [email]);
        if (existing.length > 0) {
            return res.status(400).json({ success: false, message: 'Email already exists' });
        }

        const hash = await hashPassword(password);
        await audit.create(actor, 'user', { name, email, password: hash, role }, { changes: { role: [null, role] } });

        res.status(201).json({ success: true, message: 'Registration successful' });
    } catch (err) {
        sendError(res, err);
    }
};

/* REGISTER (public) — role is always 'User', never taken from the client */
router.post('/register', validate(...registerRules), (req, res) => {
    const { name, email, password } = req.body;
    createUser(res, null, { name, email, password, role: 'User' });
});

/* LOGIN — returns a JWT the frontend sends as "Authorization: Bearer <token>" */
router.post('/login', loginLimiter, async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    try {
        const [rows] = await db.promise().query('SELECT * FROM users WHERE email = ?', [email]);

        // Some databases contain duplicate emails; accept whichever account the password matches
        let user = null;
        for (const row of rows) {
            if (await verifyPassword(password, row.password)) {
                user = row;
                break;
            }
        }
        if (rows.length === 0) await verifyPassword(password, DUMMY_HASH);

        if (!user) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        res.json({
            success: true,
            token: signToken(user),
            user_id: user.user_id,
            name: user.name,
            email: user.email,
            role: user.role
        });
    } catch (err) {
        sendError(res, err);
    }
});

/* CURRENT USER */
router.get('/me', requireAuth, async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            'SELECT user_id,name,email,role FROM users WHERE user_id = ?',
            [req.user.user_id]
        );
        if (rows.length === 0) return res.status(404).json({ success: false, message: 'User not found' });
        res.json(rows[0]);
    } catch (err) {
        sendError(res, err);
    }
});

/* CHANGE OWN PASSWORD (any logged-in role).
   A wrong current password is a 400, not 401: the frontend treats 401 as "session expired". */
router.post('/change-password', requireAuth, validate(...changePasswordRules), async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    try {
        const [rows] = await db.promise().query('SELECT name, email, password FROM users WHERE user_id = ?', [req.user.user_id]);
        if (rows.length === 0) return res.status(404).json({ success: false, message: 'User not found' });

        if (!(await verifyPassword(currentPassword, rows[0].password))) {
            return res.status(400).json({ success: false, message: 'Current password is incorrect' });
        }

        const hash = await hashPassword(newPassword);
        await audit.inTransaction(async (conn) => {
            await conn.query('UPDATE users SET password = ? WHERE user_id = ?', [hash, req.user.user_id]);
            await audit.record(conn, req.user, {
                action: 'password_changed',
                entity: 'user',
                id: req.user.user_id,
                label: audit.ENTITIES.user.label(rows[0]),
            });
        });
        res.json({ success: true, message: 'Password changed successfully' });
    } catch (err) {
        sendError(res, err);
    }
});

/* GET ALL USERS (Staff need it for the vehicle-owner picker) */
router.get('/users', requireAuth, requireRole('Admin', 'Staff'), async (req, res) => {
    try {
        res.json(await list(req.query, {
            columns: 'user_id, name, email, role',
            from: 'users',
            key: 'user_id',
            sort: { user_id: 'user_id', name: 'name', email: 'email', role: 'role' },
            search: ['name', 'email', 'role'],
        }));
    } catch (err) {
        sendError(res, err);
    }
});

/* GET RTO OFFICERS (Staff users who can evaluate driving tests) */
router.get('/users/rto', requireAuth, requireRole('Admin', 'Staff'), (req, res) => {
    db.query("SELECT user_id,name,email FROM users WHERE role = 'Staff'", (err, result) => {
        if (err) return sendError(res, err);
        res.json(result);
    });
});

/* CREATE USER (admin) — may set any role */
router.post('/users', requireAuth, requireRole('Admin'), validate(...createUserRules), (req, res) => {
    const { name, email, password, role } = req.body;
    createUser(res, req.user, { name, email, password, role });
});

/* UPDATE USER (admin) */
router.put('/users/:id', requireAuth, requireRole('Admin'), validate(...updateUserRules), async (req, res) => {
    const { name, email, role } = req.body;
    try {
        const found = await audit.update(req.user, 'user', req.params.id, { name, email, role });
        if (!found) return res.status(404).json({ success: false, message: 'User not found' });
        res.json({ success: true, message: 'User updated successfully' });
    } catch (err) {
        sendError(res, err);
    }
});

/* DELETE USER (admin) */
router.delete('/users/:id', requireAuth, requireRole('Admin'), async (req, res) => {
    try {
        const found = await audit.remove(req.user, 'user', req.params.id);
        if (!found) return res.status(404).json({ success: false, message: 'User not found' });
        res.json({ success: true, message: 'User deleted successfully' });
    } catch (err) {
        sendError(res, err);
    }
});

module.exports = router;
