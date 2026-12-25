import fs from 'node:fs';
import path from 'node:path';

/** Reads backend/.env.test (or real environment variables, which win). Nothing is hard-coded. */
function parse(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[line.slice(0, i).trim()] = v;
  }
  return out;
}

const file = process.env.TEST_ENV_FILE || path.resolve(process.cwd(), '../backend/.env.test');
const merged: Record<string, string | undefined> = { ...parse(file), ...process.env };

export const testEnv = {
  adminEmail: merged.TEST_ADMIN_EMAIL,
  adminPassword: merged.TEST_ADMIN_PASSWORD,
  apiPort: merged.TEST_API_PORT || '5055',
  webPort: merged.TEST_WEB_PORT || '5174',
  databaseUrl: merged.TEST_DATABASE_URL,
};

export function requireCredentials(): { email: string; password: string } {
  if (!testEnv.adminEmail || !testEnv.adminPassword) {
    throw new Error('TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD are not set. Copy backend/.env.test.example to backend/.env.test and fill it in.');
  }
  return { email: testEnv.adminEmail, password: testEnv.adminPassword };
}
