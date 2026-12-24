const bcrypt = require('bcryptjs');

const SALT_ROUNDS = 10;
const MIN_LENGTH = 6;

const hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS);

const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

// bcrypt hashes look like $2a$10$..., $2b$..., $2y$...
const isHashed = (value) => /^\$2[aby]\$\d{2}\$/.test(value || '');

// Compared against when the email is unknown, so a miss takes as long as a hit
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', SALT_ROUNDS);

module.exports = { hashPassword, verifyPassword, isHashed, DUMMY_HASH, MIN_LENGTH };
