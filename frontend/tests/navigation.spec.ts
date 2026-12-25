import { test, expect } from './support/fixtures';

const pages = [
  { link: 'Dashboard', url: /\/$/, heading: 'Dashboard' },
  { link: 'Clients', url: /\/clients$/, heading: 'Clients' },
  { link: 'Enquiries', url: /\/enquiries$/, heading: 'Enquiries' },
  { link: 'Follow-ups', url: /\/follow-ups$/, heading: 'Follow-ups' },
  { link: 'Projects', url: /\/projects$/, heading: 'Projects' },
  { link: 'Tasks & Milestones', url: /\/tasks$/, heading: 'Tasks & Milestones' },
  { link: 'Documents', url: /\/documents$/, heading: 'Documents' },
  { link: 'Reports', url: /\/reports$/, heading: 'Reports' },
  { link: 'Settings', url: /\/settings$/, heading: 'Settings' },
];

test.describe('Dashboard and navigation', () => {
  test('every sidebar page opens and shows its heading', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    for (const p of pages) {
      await nav.getByRole('link', { name: p.link, exact: true }).click();
      await expect(page).toHaveURL(p.url);
      await expect(page.getByRole('heading', { level: 1, name: p.heading })).toBeVisible();
    }
  });

  test('unknown URLs show the not-found page and the browser back button works', async ({ page }) => {
    await page.goto('/clients');
    await page.goto('/this-page-does-not-exist');
    await expect(page).toHaveURL(/\/404$/);
    await page.goBack(); // the redirect replaced the bad URL, so one step back returns to /clients
    await expect(page.getByRole('heading', { level: 1, name: 'Clients' })).toBeVisible();
  });

  test('dashboard figures match the numbers returned by the API', async ({ page, api }) => {
    const client = await api.createClient();
    await api.createEnquiry();
    await api.createProject(client.id, { status: 'IN_PROGRESS' });
    await page.goto('/');
    const dash = await api.get('/dashboard');
    const s = dash.stats;
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    // Each stat card shows its label next to its number; compare against the API.
    const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const [label, value] of [
      ['Total clients', s.totalClients],
      ['Active projects', s.activeProjects],
      ['Open tasks', s.openTasks],
    ] as const) {
      const re = new RegExp(`${label}\\s*${value}(?!\\d)`, 'i');
      expect(body, `${label} should show ${value}`).toMatch(re);
    }
  });

  test('dashboard updates after creating a client', async ({ page, api }) => {
    await page.goto('/');
    const before = (await api.get('/dashboard')).stats.totalClients;
    await api.createClient();
    await page.reload();
    await expect(page.locator('main')).toContainText(new RegExp(`Total clients\\s*${before + 1}(?!\\d)`, 'i'));
  });
});
