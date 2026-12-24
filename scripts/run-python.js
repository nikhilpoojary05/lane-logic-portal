// Run a command with a Python app's own virtualenv, from that app's folder.
// Usage: node scripts/run-python.js <signs|count> <args...>
//   e.g. node scripts/run-python.js count manage.py runserver 8000
const fs = require('fs');
const { spawn } = require('child_process');
const { getApp, venvPython } = require('./python-apps');

const [name, ...args] = process.argv.slice(2);
const app = getApp(name);
const python = venvPython(app.dir);

if (!fs.existsSync(python)) {
    console.error(`${app.title}: no virtualenv at ${python}`);
    console.error(`Create it with: npm run setup:python -- ${name}`);
    process.exit(1);
}

const child = spawn(python, args, { cwd: app.dir, stdio: 'inherit' });
child.on('exit', (code, signal) => process.exit(signal ? 1 : code));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
