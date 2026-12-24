const { validationResult } = require('express-validator');

/* validate(...rules) runs the express-validator rules, then rejects with 400
   listing each bad field. `error`/`message` carry the first problem so pages
   that show a single message keep working. */
const validate = (...rules) => [
    ...rules,
    (req, res, next) => {
        const result = validationResult(req);
        if (result.isEmpty()) return next();

        const errors = result.array({ onlyFirstError: true }).map((e) => ({ field: e.path, message: e.msg }));
        res.status(400).json({ success: false, error: errors[0].message, message: errors[0].message, errors });
    },
];

module.exports = validate;
