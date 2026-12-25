// Loads and validates the TEST environment. Nothing here touches your development database.
//
// Configuration comes from backend/.env.test (git-ignored; copy .env.test.example) or real environment variables:
//   TEST_DATABASE_URL     PostgreSQL URL of a DEDICATED test database (its name must contain "test")
//   TEST_ADMIN_EMAIL      admin account created by the seed for the test run
//   TEST_ADMIN_PASSWORD   its password
//   TEST_API_PORT         optional, default 5055
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const backendRoot = path.join(__dirname, '..', '..');

function parseEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    let value = line.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    out[line.slice(0, i).trim()] = value;
  }
  return out;
}

function dbIdentity(url) {
  const u = new URL(url);
  return { host: u.hostname, port: u.port || '5432', name: decodeURIComponent(u.pathname.replace(/^\//, '')) };
}

/** Refuse to run against anything that is not clearly a dedicated test database. */
function assertSafeTestDatabase(testUrl) {
  let test;
  try {
    test = dbIdentity(testUrl);
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid PostgreSQL connection URL.');
  }
  if (!/test/i.test(test.name)) {
    throw new Error(`Refusing to run: the test database name "${test.name}" must contain "test" (for example "clientflow_test").`);
  }
  const devUrl = parseEnvFile(path.join(backendRoot, '.env')).DATABASE_URL || process.env.DATABASE_URL;
  if (devUrl) {
    try {
      const dev = dbIdentity(devUrl);
      if (dev.host === test.host && dev.port === test.port && dev.name === test.name) {
        throw new Error(`Refusing to run: TEST_DATABASE_URL points at the same database as DATABASE_URL ("${dev.name}").`);
      }
    } catch (e) {
      if (e.message.startsWith('Refusing')) throw e;
    }
  }
  return test;
}

function loadTestEnv() {
  const file = process.env.TEST_ENV_FILE || path.join(backendRoot, '.env.test');
  const merged = { ...parseEnvFile(file), ...process.env }; // real environment variables win over the file

  const missing = ['TEST_DATABASE_URL', 'TEST_ADMIN_EMAIL', 'TEST_ADMIN_PASSWORD'].filter((k) => !merged[k]);
  if (missing.length) {
    throw new Error(
      `Missing test configuration: ${missing.join(', ')}.\n` +
        `Copy backend/.env.test.example to backend/.env.test and fill it in (or export these variables).`
    );
  }
  const db = assertSafeTestDatabase(merged.TEST_DATABASE_URL);
  const port = String(merged.TEST_API_PORT || 5055);
  const uploadDir = merged.TEST_UPLOAD_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'clientflow-test-uploads-'));

  const env = {
    NODE_ENV: 'test',
    PORT: port,
    DATABASE_URL: merged.TEST_DATABASE_URL,
    // Fresh random secret per run – no secret is stored in the repository.
    JWT_SECRET: merged.TEST_JWT_SECRET || crypto.randomBytes(32).toString('hex'),
    JWT_EXPIRES_IN: '1h',
    LOGIN_RATE_LIMIT: '5000', // tests log in many times from one IP; production keeps the default of 30
    CORS_ORIGIN: `http://localhost:${merged.TEST_WEB_PORT || 5174},http://127.0.0.1:${merged.TEST_WEB_PORT || 5174}`,
    ADMIN_NAME: 'Test Administrator',
    ADMIN_EMAIL: merged.TEST_ADMIN_EMAIL,
    ADMIN_PASSWORD: merged.TEST_ADMIN_PASSWORD,
    STORAGE_DRIVER: 'local',
    UPLOAD_DIR: uploadDir,
    MAX_FILE_SIZE_MB: '1', // small limit keeps the oversize-upload test fast
  };
  const passthrough = {};
  if (merged.TEST_SKIP_MIGRATE) passthrough.TEST_SKIP_MIGRATE = merged.TEST_SKIP_MIGRATE;
  return { env, passthrough, db, port, uploadDir, adminEmail: merged.TEST_ADMIN_EMAIL, adminPassword: merged.TEST_ADMIN_PASSWORD };
}

module.exports = { loadTestEnv, assertSafeTestDatabase, backendRoot, parseEnvFile };
