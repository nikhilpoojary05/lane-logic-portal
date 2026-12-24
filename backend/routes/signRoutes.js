// Traffic sign recognition for logged-in people: passes a photo to the Python app
// (Traffic_Sign(Backend), port 5001), so the browser only ever talks to this API.
const express = require('express');
const sendError = require('../utils/sendError');
const { requireAuth } = require('../middleware/auth');
const { signLimiter } = require('../middleware/rateLimits');

const router = express.Router();
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png' };
const TIMEOUT_MS = 30000;

const signServiceUrl = () => process.env.TRAFFIC_SIGN_URL || 'http://127.0.0.1:5001';

/* 'COMPULSARY_KEEP_LEFT' (the model's label, typo included) -> 'Compulsory keep left' */
const readableName = (label) => {
    const words = label.replace('COMPULSARY', 'COMPULSORY').replaceAll('_', ' ').toLowerCase();
    return (words.charAt(0).toUpperCase() + words.slice(1)).replace(/^U turn/, 'U-turn');
};

const fail = (res, status, message) => res.status(status).json({ success: false, error: message, message });

/* The request body is the image itself (Content-Type image/jpeg or image/png) */
router.post(
    '/recognize-sign',
    requireAuth,
    signLimiter,
    express.raw({ type: Object.keys(IMAGE_TYPES), limit: '5mb' }),
    async (req, res) => {
        const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        if (!IMAGE_TYPES[type] || !Buffer.isBuffer(req.body) || !req.body.length) {
            return fail(res, 400, 'Please choose a JPG or PNG photo.');
        }

        let result;
        try {
            const form = new FormData();
            form.append('file', new Blob([req.body], { type }), `sign.${IMAGE_TYPES[type]}`);
            const response = await fetch(`${signServiceUrl()}/predict`, { method: 'POST', body: form, signal: AbortSignal.timeout(TIMEOUT_MS) });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            result = await response.json();
        } catch (err) {
            console.error(`[signs] recognition service: ${err.cause?.code || err.message}`);
            return fail(res, 503, 'Sign recognition is not available right now. Please try again later.');
        }

        try {
            if (result.success) return res.json({ recognized: true, name: readableName(result.label), confidence: result.confidence });
            // The service's own error text can include file paths, so it is never passed on
            if (/^Error/.test(result.message)) return fail(res, 400, "That photo couldn't be read. Try another one.");
            res.json({ recognized: false });
        } catch (err) {
            sendError(res, err);
        }
    }
);

module.exports = router;
