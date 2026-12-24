// Request-body rules for every write route. Limits mirror the column sizes in traffic_sign.sql.
const { body } = require('express-validator');
const db = require('./db');
const { dmyToIso, isIsoDate } = require('./utils/dates');
const { SLOT_TIMES, firstBookableDate, lastBookableDate } = require('./booking');
const { MIN_LENGTH: PASSWORD_MIN } = require('./utils/passwords');

const ROLES = ['Admin', 'Staff', 'User'];
const LLR_STATUSES = ['Pending', 'Approved', 'Rejected'];
const DL_STATUSES = ['Active', 'Expired', 'Revoked'];
const TEST_STATUSES = ['Scheduled', 'Completed', 'Passed', 'Failed'];
const PASSWORD_MAX = 72; // bcrypt ignores anything longer


const text = (field, label, max) =>
    body(field).trim().notEmpty().withMessage(`${label} is required`)
        .isLength({ max }).withMessage(`${label} must be at most ${max} characters`);

const optionalText = (field, label, max) =>
    body(field).optional({ values: 'falsy' }).trim()
        .isLength({ max }).withMessage(`${label} must be at most ${max} characters`);

const id = (field, label) =>
    body(field).isInt({ min: 1 }).withMessage(`${label} is required`).toInt();

// '' or null -> null, so optional numeric fields can be left blank in forms
const blankToNull = (v) => (v === '' || v === undefined ? null : v);

const email = (field = 'email') =>
    body(field).trim().isEmail().withMessage('Enter a valid email address')
        .isLength({ max: 255 }).withMessage('Email must be at most 255 characters');

const newPassword = (field) =>
    body(field).isString().withMessage('Password is required')
        .isLength({ min: PASSWORD_MIN }).withMessage(`Password must be at least ${PASSWORD_MIN} characters`)
        .isLength({ max: PASSWORD_MAX }).withMessage(`Password must be at most ${PASSWORD_MAX} characters`);

const role = () => body('role').isIn(ROLES).withMessage('Invalid role');

// DD/MM/YYYY in the request; converted to YYYY-MM-DD for MySQL
const dmyDate = (field, label) =>
    body(field)
        .custom((v) => dmyToIso(v) !== null).withMessage(`${label} must be a real date in DD/MM/YYYY format`)
        .customSanitizer(dmyToIso);

const isoDate = (field, label) =>
    body(field).custom(isIsoDate).withMessage(`${label} must be a date in YYYY-MM-DD format`);

/* ---- users ---- */
const registerRules = [text('name', 'Name', 255), email(), newPassword('password')];
const createUserRules = [...registerRules, role()];
const updateUserRules = [text('name', 'Name', 255), email(), role()];
const changePasswordRules = [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    newPassword('newPassword'),
];

/* ---- learner licenses ---- */
const llrFieldRules = [
    dmyDate('LLR_issue_date', 'Issue date'),
    dmyDate('LLR_expiry_date', 'Expiry date').custom((expiry, { req }) => {
        if (req.body.LLR_issue_date && expiry <= req.body.LLR_issue_date) {
            throw new Error('Expiry date must be after the issue date');
        }
        return true;
    }),
    text('RTO_name', 'RTO name', 20),
    text('State', 'State', 20),
    email('Email'),
    body('status').optional({ values: 'falsy' }).isIn(LLR_STATUSES).withMessage('Invalid status'),
];
// Applicants must give a contact number (it goes on their driving license);
// admins may leave it blank, e.g. when entering an older paper application
const llrContactRule = body('contact_no')
    .if((v, { req }) => req.user.role === 'User' || (v !== undefined && v !== null && v !== ''))
    .trim().matches(/^\d{10}$/).withMessage('Contact number must be 10 digits');

// On create, the LLR number is assigned by the server; Users apply for themselves
const createLlrRules = [
    body('user_id').if((v, { req }) => req.user.role !== 'User').isInt({ min: 1 }).withMessage('User is required').toInt(),
    ...llrFieldRules,
    llrContactRule,
];
const updateLlrRules = [id('user_id', 'User'), text('LLR_no', 'LLR number', 255), ...llrFieldRules, llrContactRule];

/* ---- driving licenses ---- */
const dlRules = [
    id('user_id', 'User'),
    text('driving_license_no', 'Driving license number', 255),
    body('contact_no').trim().matches(/^\d{10}$/).withMessage('Contact number must be 10 digits'),
    text('state', 'State', 20),
    text('llr_no', 'LLR number', 255).custom(async (llrNo, { req }) => {
        const [rows] = await db.promise().query('SELECT user_id FROM learner_licenses WHERE LLR_no = ?', [llrNo]);
        if (rows.length === 0) throw new Error('No learner license with that LLR number');
        if (rows[0].user_id !== req.body.user_id) throw new Error("That LLR number belongs to a different user");
        return true;
    }),
    body('expiry_date').optional({ values: 'falsy' }).custom(isIsoDate).withMessage('Expiry date must be a date in YYYY-MM-DD format'),
    body('status').optional({ values: 'falsy' }).isIn(DL_STATUSES).withMessage('Invalid status'),
];

/* ---- vehicles ---- */
const vehicleFieldRules = [
    text('vehicle_number', 'Vehicle number', 20),
    text('chassis_number', 'Chassis number', 50),
    optionalText('model', 'Model', 100),
    optionalText('vehicle_type', 'Vehicle type', 50),
    optionalText('color', 'Color', 30),
];
const createVehicleRules = [id('owner_id', 'Owner'), ...vehicleFieldRules];
const updateVehicleRules = vehicleFieldRules;

/* ---- driving tests ---- */
const scheduleTestRules = [
    id('learner_id', 'Learner license'),
    isoDate('test_date', 'Test date').custom((date) => {
        if (date < firstBookableDate()) throw new Error('Test date must be tomorrow or later');
        if (date > lastBookableDate()) throw new Error('Test date must be within the next 3 months');
        return true;
    }),
    body('test_time')
        .matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/).withMessage('Test time must be in HH:MM format')
        .customSanitizer((t) => String(t ?? '').slice(0, 5))
        // Hourly slots only: a 10:30 booking would overlap the 10:00 and 11:00 slots
        .custom((t) => SLOT_TIMES.includes(t)).withMessage('Tests start on the hour, from 9 AM to 4 PM'),
];

const testResultRules = [
    id('test_id', 'Test'),
    body('status').isIn(TEST_STATUSES).withMessage('Invalid status'),
    body('score').customSanitizer(blankToNull).optional({ values: 'null' })
        .isInt({ min: 0, max: 100 }).withMessage('Score must be a whole number from 0 to 100').toInt(),
    body('rto_officer_id').customSanitizer(blankToNull).optional({ values: 'null' })
        .isInt({ min: 1 }).withMessage('Invalid RTO officer').toInt()
        .custom(async (officerId) => {
            const [rows] = await db.promise().query("SELECT 1 FROM users WHERE user_id = ? AND role = 'Staff'", [officerId]);
            if (rows.length === 0) throw new Error('RTO officer must be a Staff member');
            return true;
        }),
    optionalText('remarks', 'Remarks', 1000),
];

module.exports = {
    ROLES,
    registerRules,
    createUserRules,
    updateUserRules,
    changePasswordRules,
    createLlrRules,
    updateLlrRules,
    dlRules,
    createVehicleRules,
    updateVehicleRules,
    scheduleTestRules,
    testResultRules,
};
