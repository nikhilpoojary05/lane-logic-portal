const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { sendMail } = require('../mailer');
const audit = require('../audit');
const sendError = require('../utils/sendError');
const { hashPassword, MIN_LENGTH } = require('../utils/passwords');
const { otpRequestLimiter, otpVerifyLimiter } = require('../middleware/rateLimits');
const router = express.Router();

const OTP_TTL_MINUTES = 10;
const MAX_FAILED_ATTEMPTS = 5;

// Wrong guesses per email since the last OTP was issued (in memory; resets on restart)
const failedAttempts = new Map();

const sameCode = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const clearOtp = (email) =>
  db.promise().query('UPDATE users SET otp = NULL, otp_expiry = NULL WHERE email = ?', [email]);

// Same reply whether or not the email is registered, so this can't be used to probe accounts
const OTP_SENT = { success: true, message: 'If that email is registered, an OTP has been sent to it.' };

// Generate OTP and send email
router.post('/forgot-password', otpRequestLimiter, async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

  try {
    const [users] = await db.promise().query('SELECT user_id FROM users WHERE email = ?', [email]);
    if (users.length === 0) return res.json(OTP_SENT);

    const otp = crypto.randomInt(100000, 1000000);
    await db.promise().query(
      'UPDATE users SET otp = ?, otp_expiry = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE email = ?',
      [otp, OTP_TTL_MINUTES, email]
    );
    failedAttempts.delete(email);

    try {
      await sendMail({
        to: email,
        subject: 'Reset Password OTP',
        text: `Your OTP is ${otp}. It expires in ${OTP_TTL_MINUTES} minutes.`,
      });
    } catch (mailErr) {
      await clearOtp(email);
      return sendError(res, mailErr, 'Could not send OTP email. Please try again later.');
    }

    res.json(OTP_SENT);
  } catch (err) {
    sendError(res, err);
  }
});

// Reset password
router.post('/reset-password', otpVerifyLimiter, async (req, res) => {
  const { email, otp, newPassword } = req.body;
  if (!email || !otp || !newPassword) {
    return res.status(400).json({ success: false, message: 'Email, OTP and new password are required' });
  }
  if (newPassword.length < MIN_LENGTH) {
    return res.status(400).json({ success: false, message: `Password must be at least ${MIN_LENGTH} characters` });
  }

  try {
    const [rows] = await db.promise().query(
      'SELECT otp, otp_expiry > NOW() AS still_valid FROM users WHERE email = ? AND otp IS NOT NULL',
      [email]
    );
    const record = rows[0];

    if (!record || !record.still_valid || !sameCode(record.otp, otp)) {
      if (record) {
        const attempts = (failedAttempts.get(email) || 0) + 1;
        failedAttempts.set(email, attempts);
        if (attempts >= MAX_FAILED_ATTEMPTS || !record.still_valid) {
          failedAttempts.delete(email);
          await clearOtp(email);
        }
      }
      return res.status(401).json({ success: false, message: 'Invalid or expired OTP' });
    }

    // OTP is single use: clear it in the same update that sets the new password
    const hash = await hashPassword(newPassword);
    await audit.inTransaction(async (conn) => {
      const [accounts] = await conn.query('SELECT user_id, name, email FROM users WHERE email = ? FOR UPDATE', [email]);
      await conn.query('UPDATE users SET password = ?, otp = NULL, otp_expiry = NULL WHERE email = ?', [hash, email]);
      for (const account of accounts) {
        await audit.record(conn, account, {
          action: 'password_reset',
          entity: 'user',
          id: account.user_id,
          label: audit.ENTITIES.user.label(account),
        });
      }
    });
    failedAttempts.delete(email);

    res.json({ success: true, message: 'Password reset successful' });
  } catch (err) {
    sendError(res, err);
  }
});

module.exports = router;
