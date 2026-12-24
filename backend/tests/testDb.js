// Shared by globalSetup and setupEnv: which database the tests use.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

// setupEnv rewrites DB_NAME, and test files share process.env, so remember the original
process.env.REAL_DB_NAME = process.env.REAL_DB_NAME || process.env.DB_NAME;
const realDb = process.env.REAL_DB_NAME;
const testDb = process.env.TEST_DB_NAME || `${realDb || 'traffic_sign'}_test`;

if (testDb === realDb) {
    throw new Error(`TEST_DB_NAME must differ from DB_NAME (${realDb}); the test run drops and recreates it.`);
}

module.exports = { testDb };
