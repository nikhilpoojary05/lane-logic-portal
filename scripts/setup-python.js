// Create each Python app's .venv and install its requirements.
// Usage: node scripts/setup-python.js            (both apps)
//        node scripts/setup-python.js count      (just one)
// Uses the "python" on PATH; set PYTHON to pick another, e.g. PYTHON="py -3.11".
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { APPS, getApp, venvPython } = require('./python-apps');

const [basePython, ...basePythonArgs] = (process.env.PYTHON || 'python').split(' ');

const run = (cmd, args, cwd) => {
    console.log(`\n> ${[cmd, ...args].join(' ')}`);
    const result = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
    if (result.status !== 0) {
        console.error(`Failed (exit ${result.status ?? result.error?.message}).`);
        process.exit(1);
    }
};

const names = process.argv.slice(2);
for (const name of names.length ? names : Object.keys(APPS)) {
    const app = getApp(name);
    console.log(`\n=== ${app.title}`);

    const python = venvPython(app.dir);
    const works = fs.existsSync(python) && spawnSync(python, ['-c', 'pass']).status === 0;
    if (!works) {
        if (fs.existsSync(python)) {
            // e.g. created with a Python that has since been uninstalled
            console.log(`Existing .venv can't start Python; recreating it.`);
        }
        run(basePython, [...basePythonArgs, '-m', 'venv', '--clear', '.venv'], app.dir);
    }
    // setuptools ships with every new venv and is often out of date (and flagged by audits)
    run(python, ['-m', 'pip', 'install', '--upgrade', 'pip', 'setuptools'], app.dir);
    run(python, ['-m', 'pip', 'install', '-r', 'requirements.txt'], app.dir);
}

console.log('\nPython apps ready.');
