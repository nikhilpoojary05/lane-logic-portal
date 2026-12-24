// Runs in every test file before any app code is loaded.
const { testDb } = require('./testDb');

process.env.DB_NAME = testDb; // dotenv never overrides variables that are already set
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-only-secret';
