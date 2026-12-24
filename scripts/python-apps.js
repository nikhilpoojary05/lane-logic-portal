// The two Python apps, by short name. (Their folder names contain parentheses,
// which break npm scripts on Windows, so scripts refer to them by these names.)
const path = require('path');

const ROOT = path.join(__dirname, '..');

const APPS = {
    signs: { dir: path.join(ROOT, 'Traffic_Sign(Backend)'), title: 'Traffic sign recognition (Flask, port 5001)' },
    count: { dir: path.join(ROOT, 'vehiclecount(backend)'), title: 'Vehicle counter (Django, port 8000)' },
};

const venvPython = (appDir) =>
    process.platform === 'win32'
        ? path.join(appDir, '.venv', 'Scripts', 'python.exe')
        : path.join(appDir, '.venv', 'bin', 'python');

const getApp = (name) => {
    const app = APPS[name];
    if (!app) {
        console.error(`Unknown app "${name}". Use one of: ${Object.keys(APPS).join(', ')}`);
        process.exit(2);
    }
    return app;
};

module.exports = { APPS, venvPython, getApp };
