// Entry point for `npm run test:api`:
//   1. loads + validates the test environment (dedicated test database only)
//   2. migrates + seeds the test database
//   3. starts the API on a test port with a throw-away JWT secret and upload directory
//   4. runs every tests/*.test.js with Node's built-in test runner
//   5. stops the API and removes the temporary upload directory
// Pass file names to run a subset:  npm run test:api -- tests/auth.test.js
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { loadTestEnv, backendRoot } = require('./support/env');
const { prepareDatabase } = require('./support/prepare-db');

async function waitForHealth(url, server, timeoutMs = 40000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (server.exitCode !== null) throw new Error('The test API exited before it became ready (see its log above).');
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`The test API did not become healthy within ${timeoutMs / 1000}s.`);
}

async function main() {
  let cfg;
  try {
    cfg = loadTestEnv();
  } catch (e) {
    console.error(`\n[test] ${e.message}\n`);
    process.exit(2);
  }
  console.log(`[test] database "${cfg.db.name}" on ${cfg.db.host}:${cfg.db.port} · API port ${cfg.port}`);
  prepareDatabase(cfg.env);

  const childEnv = { ...process.env, ...cfg.env };
  const server = spawn(process.execPath, ['src/server.js'], { cwd: backendRoot, env: childEnv, stdio: ['ignore', 'inherit', 'inherit'] });
  let exitCode = 1;
  try {
    const apiUrl = `http://127.0.0.1:${cfg.port}/api`;
    await waitForHealth(`${apiUrl}/health`, server);

    const args = process.argv.slice(2);
    const files = args.length
      ? args
      : fs
          .readdirSync(path.join(__dirname))
          .filter((f) => f.endsWith('.test.js'))
          .sort()
          .map((f) => path.join('tests', f));

    // Remove leftovers of earlier crashed runs (ZZTEST-prefixed records only).
    await new Promise((resolve) => {
      const sweep = spawn(process.execPath, ['-e', "const h=require('./tests/support/helpers');h.cleanup({all:true}).then(()=>h.disconnect())"], { cwd: backendRoot, stdio: 'inherit', env: { ...childEnv, API_URL: apiUrl } });
      sweep.on('exit', resolve);
    });

    fs.mkdirSync(path.join(__dirname, 'reports'), { recursive: true });
    const junit = path.join('tests', 'reports', 'api-junit.xml');
    const testArgs = ['--test', '--test-concurrency=1', '--test-reporter=spec', '--test-reporter-destination=stdout', '--test-reporter=junit', `--test-reporter-destination=${junit}`, ...files];
    const tests = spawn(process.execPath, testArgs, {
      cwd: backendRoot,
      stdio: 'inherit',
      env: { ...childEnv, API_URL: apiUrl, TEST_JWT_SECRET: cfg.env.JWT_SECRET, TEST_UPLOAD_DIR: cfg.uploadDir, TEST_MAX_FILE_BYTES: String(1024 * 1024) },
    });
    exitCode = await new Promise((resolve) => tests.on('exit', (code) => resolve(code ?? 1)));
  } catch (e) {
    console.error(`\n[test] ${e.message}\n`);
  } finally {
    server.kill('SIGTERM');
    fs.rmSync(cfg.uploadDir, { recursive: true, force: true });
  }
  process.exit(exitCode);
}

main();
