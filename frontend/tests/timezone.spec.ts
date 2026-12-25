import { test, expect } from './support/fixtures';
import { dateOnly } from './support/data';

// Date-only fields (project deadline, task due date) are calendar dates: a user must see - and re-save - the same
// day whatever time zone their browser is in.
const zones = ['Asia/Kolkata', 'America/Los_Angeles', 'America/New_York', 'Pacific/Auckland'];

function expectedLabel(isoDate: string) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

for (const timezoneId of zones) {
  test.describe(`Date-only fields in ${timezoneId}`, () => {
    test.use({ timezoneId });

    test('project deadline is displayed as the saved calendar date', async ({ page, api }) => {
      const client = await api.createClient();
      const deadline = dateOnly(20);
      const project = await api.createProject(client.id, { deadline });
      await page.goto(`/projects/${project.id}`);
      await expect(page.getByRole('heading', { level: 1, name: project.title })).toBeVisible();
      await expect(page.locator('main')).toContainText(expectedLabel(deadline));
    });

    test('editing a project shows the saved deadline in the date input', async ({ page, api }) => {
      const client = await api.createClient();
      const deadline = dateOnly(20);
      const project = await api.createProject(client.id, { deadline });
      await page.goto(`/projects/${project.id}`);
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      await expect(page.getByRole('dialog').getByLabel('Deadline')).toHaveValue(deadline);
    });
  });
}
