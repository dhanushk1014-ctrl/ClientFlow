import { test, expect, toastText } from './support/fixtures';
import { uniq, dateOnly } from './support/data';

test.describe('Projects', () => {
  test('validates the project form (required fields and deadline before start date)', async ({ page, api }) => {
    await api.createClient();
    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).click();
    const dialog = page.getByRole('dialog', { name: 'New project' });
    await dialog.getByRole('button', { name: 'Create project' }).click();
    await expect(dialog.getByText(/title is required/i)).toBeVisible();
    await expect(dialog.locator('p').filter({ hasText: /select a client|client is required/i })).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test('creates a project linked to a client and shows it on the detail page', async ({ page, api }) => {
    const client = await api.createClient();
    const title = uniq('Portal build');
    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).click();
    const dialog = page.getByRole('dialog', { name: 'New project' });
    await dialog.getByLabel('Project title').fill(title);
    await dialog.getByLabel('Client').selectOption(client.id);
    await dialog.getByLabel('Start date').fill(dateOnly(0));
    await dialog.getByLabel('Deadline').fill(dateOnly(45));
    await dialog.getByLabel('Priority').selectOption('HIGH');
    await dialog.getByLabel('Budget (₹, optional)').fill('150000');
    await dialog.getByLabel('Project scope').fill('Customer portal with invoices');
    await dialog.getByRole('button', { name: 'Create project' }).click();
    await toastText(page, 'Project created');
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByLabel('Project priority')).toHaveValue('HIGH');

    const [saved] = (await api.getFull<{ data: any[] }>(`/projects?q=${encodeURIComponent(title)}`)).data;
    expect(saved).toMatchObject({ title, clientId: client.id, priority: 'HIGH', status: 'PLANNING' });
    expect(saved.deadline.slice(0, 10)).toBe(dateOnly(45));
    expect(Number(saved.budget)).toBe(150000);
  });

  test('rejects a deadline earlier than the start date', async ({ page, api }) => {
    const client = await api.createClient();
    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).click();
    const dialog = page.getByRole('dialog', { name: 'New project' });
    await dialog.getByLabel('Project title').fill(uniq('Bad dates'));
    await dialog.getByLabel('Client').selectOption(client.id);
    await dialog.getByLabel('Start date').fill(dateOnly(10));
    await dialog.getByLabel('Deadline').fill(dateOnly(2));
    await dialog.getByRole('button', { name: 'Create project' }).click();
    await expect(dialog.getByText(/deadline.*(before|earlier|after)|(before|earlier).*start/i)).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test('changes status and priority from the detail page, filters the list, and persists', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id);
    await page.goto(`/projects/${project.id}`);
    await page.getByLabel('Project status').selectOption('ON_HOLD');
    await toastText(page, 'Status updated');
    await page.getByLabel('Project priority').selectOption('CRITICAL');
    await toastText(page, 'Priority updated');
    await expect.poll(async () => (await api.get(`/projects/${project.id}`)).status).toBe('ON_HOLD');
    expect((await api.get(`/projects/${project.id}`)).priority).toBe('CRITICAL');

    await page.reload();
    await expect(page.getByLabel('Project status')).toHaveValue('ON_HOLD');

    await page.goto('/projects');
    await page.getByPlaceholder(/search/i).first().fill(project.title);
    await expect(page.getByRole('row', { name: new RegExp(project.title) })).toBeVisible();
    await page.getByLabel('All statuses').selectOption('COMPLETED');
    await expect(page.getByRole('row', { name: new RegExp(project.title) })).toHaveCount(0);
    await page.getByLabel('All statuses').selectOption('ON_HOLD');
    await expect(page.getByRole('row', { name: new RegExp(project.title) })).toBeVisible();
  });

  test('overdue projects are flagged in the list', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id, { startDate: dateOnly(-30), deadline: dateOnly(-2), status: 'IN_PROGRESS' });
    await page.goto('/projects');
    await page.getByPlaceholder(/search/i).first().fill(project.title);
    await expect(page.getByRole('row', { name: new RegExp(project.title) })).toContainText(/overdue/i);
  });
});
