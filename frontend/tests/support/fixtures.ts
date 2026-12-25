import { test as base, expect, type Page } from '@playwright/test';
import { Api } from './data';

/**
 * Extends Playwright's test with:
 *  - `consoleErrors`: every unexpected console error / uncaught page error / HTTP 5xx is recorded and the test fails
 *    at the end if any occurred (expected 4xx validation responses are not errors).
 *  - `api`: authenticated client for the real API, used to arrange data and to compare the UI with the database.
 */
export const test = base.extend<{ api: Api; guard: void }>({
  api: async ({ request }, use) => {
    await use(new Api(request));
  },
  guard: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const text = m.text();
        if (/Failed to load resource: the server responded with a status of 4\d\d/.test(text)) return; // expected API validation / auth responses
        if (/Failed to load resource: net::ERR_/.test(text)) return; // network-level failures are checked per request below
        problems.push(`console.error: ${text}`);
      });
      page.on('requestfailed', (r) => {
        const url = new URL(r.url());
        const own = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
        // Failures of the app's own requests matter; third-party assets (e.g. Google Fonts) may be unreachable offline.
        if (own && !/net::ERR_ABORTED/.test(r.failure()?.errorText ?? '')) problems.push(`request failed: ${r.method()} ${r.url()} ${r.failure()?.errorText}`);
      });
      page.on('response', (r) => {
        if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.request().method()} ${r.url()}`);
      });
      await use();
      expect(problems, 'unexpected browser console errors / server errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function toastText(page: Page, text: string | RegExp) {
  await expect(page.getByRole('status').filter({ hasText: text }).first()).toBeVisible();
}
