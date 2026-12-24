// The one Gmail transport, shared by password-reset codes and notifications.
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL,
        pass: process.env.EMAIL_PASSWORD,
    },
});

const sendMail = (options) => transporter.sendMail({ from: process.env.EMAIL, ...options });

module.exports = { sendMail };
