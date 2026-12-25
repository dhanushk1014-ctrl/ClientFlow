// Applies the committed Prisma migrations to the TEST database and seeds service categories + the test admin.
const { spawnSync } = require('child_process');
const { backendRoot } = require('./env');

function run(cmd, args, env) {
  const res = spawnSync(cmd, args, {
    cwd: backendRoot,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32' && cmd.toLowerCase().endsWith('.cmd')
  });

  if (res.error) throw res.error;

  if (res.status !== 0) {
    throw new Error(`Command failed: ${cmd} ${args.join(' ')}`);
  }
}

function prepareDatabase(env) {
  const full = { ...process.env, ...env };
  if (!process.env.TEST_SKIP_MIGRATE) {
    console.log('[test] applying migrations to the test database…');
    run(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['prisma', 'migrate', 'deploy'], full);
  } else {
    console.log('[test] TEST_SKIP_MIGRATE is set – assuming the schema is already applied');
  }
  console.log('[test] seeding service categories and test admin…');
  run(process.execPath, ['prisma/seed.js'], full);
}

module.exports = { prepareDatabase };
