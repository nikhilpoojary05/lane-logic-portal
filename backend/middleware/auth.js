const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
    throw new Error('JWT_SECRET is not set. Add it to backend/.env (see .env.example).');
}

const TOKEN_TTL = '8h';

const signToken = (user) =>
    jwt.sign({ user_id: user.user_id, role: user.role }, JWT_SECRET, { expiresIn: TOKEN_TTL });

/* Reject requests without a valid "Authorization: Bearer <token>" header.
   On success, req.user = { user_id, role }. */
const requireAuth = (req, res, next) => {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
        return res.status(401).json({ success: false, message: 'Please log in' });
    }

    try {
        const { user_id, role } = jwt.verify(token, JWT_SECRET);
        req.user = { user_id, role };
        next();
    } catch {
        return res.status(401).json({ success: false, message: 'Session expired. Please log in again' });
    }
};

/* Use after requireAuth: requireRole('Admin', 'Staff') */
const requireRole = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
        return res.status(403).json({ success: false, message: 'You do not have permission to do this' });
    }
    next();
};

module.exports = { signToken, requireAuth, requireRole };
