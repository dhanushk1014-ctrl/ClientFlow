// Prints one combined summary of the last API run (JUnit XML) and the last browser run (Playwright JSON).
const fs = require('fs');
const path = require('path');

const rows = [];
const api = path.join(__dirname, '..', 'backend', 'tests', 'reports', 'api-junit.xml');
if (fs.existsSync(api)) {
  const xml = fs.readFileSync(api, 'utf8');
  const top = xml.match(/<testsuites[^>]*>/)?.[0] || '';
  const num = (k) => Number((top.match(new RegExp(`${k}="(\\d+)"`)) || [])[1] || 0);
  // node:test reports suites as <testsuite> too; count only leaf testcases to avoid double counting.
  const cases = [...xml.matchAll(/<testcase [^>]*?(\/>|>[\s\S]*?<\/testcase>)/g)].map((m) => m[0]);
  const failed = cases.filter((c) => /<failure|<error/.test(c)).length;
  const skipped = cases.filter((c) => /<skipped/.test(c)).length;
  rows.push(['API (node:test)', cases.length || num('tests'), cases.length - failed - skipped, failed, skipped]);
} else rows.push(['API (node:test)', '-', '-', '-', 'not run']);

const e2e = path.join(__dirname, '..', 'frontend', 'test-results', 'results.json');
if (fs.existsSync(e2e)) {
  const s = JSON.parse(fs.readFileSync(e2e, 'utf8')).stats || {};
  const passed = s.expected || 0, failed = s.unexpected || 0, skipped = s.skipped || 0, flaky = s.flaky || 0;
  rows.push(['Browser (Playwright)', passed + failed + skipped + flaky, passed + flaky, failed, skipped]);
} else rows.push(['Browser (Playwright)', '-', '-', '-', 'not run']);

const pad = (v, n) => String(v).padEnd(n);
console.log(`\n${pad('Suite', 24)}${pad('Total', 8)}${pad('Passed', 8)}${pad('Failed', 8)}Skipped`);
for (const r of rows) console.log(`${pad(r[0], 24)}${pad(r[1], 8)}${pad(r[2], 8)}${pad(r[3], 8)}${r[4]}`);
console.log('');
const bad = rows.some((r) => Number(r[3]) > 0);
process.exit(bad ? 1 : 0);
