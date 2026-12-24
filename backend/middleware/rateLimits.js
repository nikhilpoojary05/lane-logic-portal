const { rateLimit } = require('express-rate-limit');

const limiter = (limit, message) =>
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { success: false, error: message, message },
    });

// Per client IP, per 15 minutes
const loginLimiter = limiter(10, 'Too many login attempts. Try again in 15 minutes.');
const otpRequestLimiter = limiter(5, 'Too many OTP requests. Try again in 15 minutes.');
const otpVerifyLimiter = limiter(10, 'Too many reset attempts. Try again in 15 minutes.');
const signLimiter = limiter(60, 'Too many photos. Try again in 15 minutes.');
const verifyLimiter = limiter(100, 'Too many license checks. Try again in 15 minutes.');

module.exports = { verifyLimiter, signLimiter, loginLimiter, otpRequestLimiter, otpVerifyLimiter };
