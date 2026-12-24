// MySQL errors that mean "bad input" rather than "server broke"
const CLIENT_ERRORS = {
    ER_DUP_ENTRY: [409, 'A record with this value already exists'],
    ER_NO_REFERENCED_ROW_2: [400, 'A referenced record does not exist'],
    ER_ROW_IS_REFERENCED_2: [409, 'This record is still in use and cannot be removed'],
};

// Log the real error server-side; send the client only a generic message.
// Both `error` and `message` are set because frontend pages read either one.
const sendError = (res, err, message = 'Something went wrong. Please try again.') => {
    let status = 500;
    const known = err && CLIENT_ERRORS[err.code];
    if (known) {
        [status, message] = known;
    } else {
        console.error(err);
    }

    return res.status(status).json({ success: false, error: message, message });
};

module.exports = sendError;
