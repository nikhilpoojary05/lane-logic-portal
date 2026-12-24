const crypto = require('crypto');

/* The code inside a digital license's QR: "<dl_id>-<signature>". Only this server
   can make the signature, so nobody can invent a code or count through other
   people's licenses. The license number is signed too: if an admin corrects it,
   copies printed with the old number stop working. */

// Signing with a key made just for this keeps license codes and login tokens apart
const key = () => crypto.createHmac('sha256', process.env.JWT_SECRET).update('license-qr').digest();

const sign = (dlId, licenseNo) =>
    crypto.createHmac('sha256', key()).update(`${dlId}:${licenseNo}`).digest('base64url').slice(0, 22);

const makeCode = ({ dl_id, driving_license_no }) => `${dl_id}-${sign(dl_id, driving_license_no)}`;

/* The dl_id a code claims to be for, or null if it isn't shaped like a code */
const claimedId = (code) => {
    const match = /^([1-9]\d{0,9})-[\w-]{22}$/.exec(String(code));
    return match ? Number(match[1]) : null;
};

const isGenuine = (code, license) => {
    const given = Buffer.from(String(code));
    const expected = Buffer.from(makeCode(license));
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
};

module.exports = { makeCode, claimedId, isGenuine };
