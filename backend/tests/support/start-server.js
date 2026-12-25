// Starts the API against the TEST database in the foreground. Used by Playwright's webServer.
const { loadTestEnv } = require('./env');
const { prepareDatabase } = require('./prepare-db');

let cfg;
try {
  cfg = loadTestEnv();
} catch (e) {
  console.error(`\n[test] ${e.message}\n`);
  process.exit(1);
}
Object.assign(process.env, cfg.env, cfg.passthrough);
try {
  prepareDatabase(cfg.env);
} catch (e) {
  console.error(`\n[test] ${e.message}\n`);
  process.exit(1);
}
console.log(`[test] API for browser tests -> port ${cfg.port}, database "${cfg.db.name}"`);
require('../../src/server.js');
