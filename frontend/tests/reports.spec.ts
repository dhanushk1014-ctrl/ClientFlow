import { test, expect, toastText } from './support/fixtures';
import fs from 'node:fs';

test.describe('Reports', () => {
  test('previews each report type with data from the API', async ({ page, api }) => {
    const client = await api.createClient();
    await api.createEnquiry();
    const project = await api.createProject(client.id);
    await api.createTask(project.id);
    await page.goto('/reports');
    await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
    for (const type of ['Clients', 'Enquiries', 'Projects', 'Tasks', 'Follow-ups']) {
      await page.getByRole('button', { name: type, exact: true }).click();
      await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Projects', exact: true }).click();
    await expect(page.getByText(project.title)).toBeVisible();
  });

  test('exports CSV and PDF files', async ({ page, api }) => {
    const client = await api.createClient();
    await page.goto('/reports');
    await page.getByRole('button', { name: 'Clients', exact: true }).click();
    await expect(page.getByText(client.companyName)).toBeVisible();

    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
    await toastText(page, 'CSV downloaded');
    expect(csv.suggestedFilename()).toMatch(/^clientflow-clients-\d{4}-\d{2}-\d{2}\.csv$/);
    const text = fs.readFileSync(await csv.path(), 'utf8');
    expect(text).toContain('Company,Contact,Email');
    expect(text).toContain(client.companyName);

    const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
    await toastText(page, 'PDF downloaded');
    expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
    expect(fs.readFileSync(await pdf.path()).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
