// Issuing a driving license when an applicant passes their driving test.
const crypto = require('crypto');

const LICENSE_VALIDITY_YEARS = 20;
const MAX_NUMBER_ATTEMPTS = 5;

/* 15 characters like the existing licenses (e.g. KA0149041669830): the state
   code from the LLR number ("KA123456" -> "KA"), the year, then 9 random digits. */
const newLicenseNumber = (llrNo) => {
    const state = (/^[A-Z]{2}/.exec(llrNo || '') || ['XX'])[0];
    const digits = String(crypto.randomInt(0, 1e9)).padStart(9, '0');
    return `${state}${new Date().getFullYear()}${digits}`;
};

/* Issue a license for a passed test, inside the caller's transaction `conn`.
   Returns one of:
     { issued: true, license }                   - a new license was created
     { issued: false, reason: 'already_issued', license }
     { issued: false, reason: 'missing_contact' } - older LLR without a phone number */
const issueLicenseForPassedTest = async (conn, testId) => {
    const [[applicant]] = await conn.query(
        `SELECT ll.user_id, ll.LLR_no, ll.State, ll.contact_no
         FROM driving_test dt JOIN learner_licenses ll ON ll.ll_id = dt.learner_id
         WHERE dt.test_id = ?`,
        [testId]
    );

    // Locking read: a second "Passed" saved at the same moment waits here and then
    // sees this license, so one LLR can never get two licenses
    const [[existing]] = await conn.query(
        `SELECT dl_id, driving_license_no, DATE_FORMAT(expiry_date, '%Y-%m-%d') AS expiry_date
         FROM driving_licenses WHERE llr_no = ? LIMIT 1 FOR UPDATE`,
        [applicant.LLR_no]
    );
    if (existing) return { issued: false, reason: 'already_issued', license: existing };
    if (!applicant.contact_no) return { issued: false, reason: 'missing_contact' };

    for (let attempt = 1; attempt <= MAX_NUMBER_ATTEMPTS; attempt++) {
        const number = newLicenseNumber(applicant.LLR_no);
        const [[taken]] = await conn.query('SELECT 1 FROM driving_licenses WHERE driving_license_no = ?', [number]);
        if (taken) continue;

        const [result] = await conn.query(
            `INSERT INTO driving_licenses (user_id, driving_license_no, contact_no, state, llr_no, issue_date, expiry_date, status)
             VALUES (?, ?, ?, ?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? YEAR), 'Active')`,
            [applicant.user_id, number, applicant.contact_no, applicant.State, applicant.LLR_no, LICENSE_VALIDITY_YEARS]
        );
        const [[license]] = await conn.query(
            `SELECT dl_id, driving_license_no, DATE_FORMAT(expiry_date, '%Y-%m-%d') AS expiry_date
             FROM driving_licenses WHERE dl_id = ?`,
            [result.insertId]
        );
        return { issued: true, license };
    }
    throw new Error('Could not generate a unique driving license number');
};

module.exports = { issueLicenseForPassedTest, newLicenseNumber, LICENSE_VALIDITY_YEARS };
