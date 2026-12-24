// Emails to applicants about their test and license (including expiry reminders).
//
// Off unless NOTIFY_BY_EMAIL=1: the demo data uses real-looking addresses, and
// testing (e.g. staff marking a test Passed) shouldn't email real people. When
// off, each message is logged instead. A failed send is logged and never fails
// the request that triggered it.
const db = require('./db');
const { sendMail } = require('./mailer');
const { formatDate, formatTime } = require('./utils/dates');

const enabled = () => process.env.NOTIFY_BY_EMAIL === '1';

/* Resolves to true only if the email was actually sent */
const deliver = async (to, subject, text) => {
    if (!enabled()) {
        if (process.env.NODE_ENV !== 'test') console.log(`[notify] email off, not sent to ${to}: ${subject}`);
        return false;
    }
    try {
        await sendMail({ to, subject, text });
        return true;
    } catch (err) {
        console.error(`[notify] could not email ${to}: ${err.message}`);
        return false;
    }
};

const applicantForLearner = async (learnerId) => {
    const [[row]] = await db.promise().query(
        'SELECT u.name, u.email FROM learner_licenses ll JOIN users u ON u.user_id = ll.user_id WHERE ll.ll_id = ?',
        [learnerId]
    );
    return row;
};

/* Each of these resolves even if the email fails, so callers can simply await them. */
const safely = (fn) => async (...args) => {
    try {
        await fn(...args);
    } catch (err) {
        console.error(`[notify] ${err.message}`);
    }
};

const testBooked = safely(async (learnerId, { test_date, test_time }) => {
    const who = await applicantForLearner(learnerId);
    if (!who) return;
    await deliver(
        who.email,
        'Your driving test is booked',
        `Hello ${who.name},\n\nYour driving test is booked for ${formatDate(test_date)} at ${formatTime(test_time)}.\n` +
            'Please bring your learner\'s license.\n\nLane Logic'
    );
});

const testResult = safely(async (learnerId, { status, score }) => {
    if (status !== 'Passed' && status !== 'Failed') return;
    const who = await applicantForLearner(learnerId);
    if (!who) return;
    const scoreText = score != null ? ` with a score of ${score}` : '';
    const next = status === 'Passed' ? '' : '\nYou can book a retest from My Applications.';
    await deliver(
        who.email,
        `Your driving test result: ${status}`,
        `Hello ${who.name},\n\nYou ${status === 'Passed' ? 'passed' : 'did not pass'} your driving test${scoreText}.${next}\n\nLane Logic`
    );
});

const licenseIssued = safely(async (learnerId, { driving_license_no, expiry_date }) => {
    const who = await applicantForLearner(learnerId);
    if (!who) return;
    await deliver(
        who.email,
        'Your driving license has been issued',
        `Hello ${who.name},\n\nYour driving license ${driving_license_no} has been issued and is valid until ${formatDate(expiry_date)}.\n\nLane Logic`
    );
});

/* Resolves to true if sent, so reminders.js knows whether to try again */
const licenseExpiring = ({ entity, number, expiry_date, daysLeft, status, name, email }) => {
    const when = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
    const what = entity === 'learner_license' ? "learner's license" : 'driving license';
    let advice = 'Contact your RTO to renew it before then.';
    if (entity === 'learner_license') {
        advice = status === 'Approved'
            ? 'Take your driving test before then: you can book one from My Applications.'
            : 'It is still waiting for approval, so you can\'t book a driving test yet. Please contact your RTO.';
    }
    return deliver(
        email,
        `Your ${what} expires ${when}`,
        `Hello ${name},\n\nYour ${what} ${number} expires ${when}, on ${formatDate(expiry_date)}. ${advice}\n\nLane Logic`
    );
};

module.exports = { enabled, testBooked, testResult, licenseIssued, licenseExpiring };
