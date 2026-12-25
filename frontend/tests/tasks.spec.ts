import { test, expect, toastText } from './support/fixtures';
import { uniq, dateOnly } from './support/data';

const progress = (page: import('@playwright/test').Page) => page.getByRole('progressbar').first();

test.describe('Milestones and tasks', () => {
  test('adds milestones and tasks, completes a task, and progress updates', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id);
    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: 'Milestones & tasks' }).click();

    // milestone
    const milestone = uniq('Design phase');
    await page.getByRole('button', { name: 'Add milestone' }).click();
    const md = page.getByRole('dialog', { name: /milestone/i });
    await md.getByRole('button', { name: 'Add milestone' }).click();
    await expect(md.getByText(/title is required/i)).toBeVisible();
    await md.getByLabel('Milestone title').fill(milestone);
    await md.getByLabel('Due date').fill(dateOnly(14));
    await md.getByRole('button', { name: 'Add milestone' }).click();
    await toastText(page, 'Milestone added');
    await expect(page.getByText(milestone)).toBeVisible();

    // two tasks
    const t1 = uniq('Wireframes');
    const t2 = uniq('Mockups');
    for (const title of [t1, t2]) {
      await page.getByRole('button', { name: 'Add task', exact: true }).click();
      const td = page.getByRole('dialog', { name: /task/i });
      await td.getByLabel('Task title').fill(title);
      await td.getByLabel('Milestone').selectOption({ label: milestone });
      await td.getByLabel('Due date').fill(dateOnly(7));
      await td.getByRole('button', { name: 'Add task' }).click();
      await toastText(page, 'Task added');
      await expect(page.getByText(title)).toBeVisible();
    }
    expect(await api.get<any[]>(`/tasks?projectId=${project.id}`)).toHaveLength(2);
    await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');

    // complete one task -> 50 %
    await page.getByLabel(`Mark ${t1} as completed`).click();
    await expect(progress(page)).toHaveAttribute('aria-valuenow', '50');
    const live = await api.get(`/projects/${project.id}`);
    expect(live.progress).toMatchObject({ completed: 1, total: 2, percent: 50 });
    const tasks = await api.get<any[]>(`/tasks?projectId=${project.id}`);
    expect(tasks.find((t) => t.title === t1).status).toBe('COMPLETED');
    expect(tasks.find((t) => t.title === t2).status).not.toBe('COMPLETED');

    // survives a refresh
    await page.reload();
    await page.getByRole('button', { name: 'Milestones & tasks' }).click();
    await expect(page.getByLabel(`Mark ${t1} as completed`)).toBeChecked();
    await expect(progress(page)).toHaveAttribute('aria-valuenow', '50');

    // complete the other one -> 100 %, un-complete -> back to 50 %
    await page.getByLabel(`Mark ${t2} as completed`).click();
    await expect(progress(page)).toHaveAttribute('aria-valuenow', '100');
    await page.getByLabel(`Mark ${t2} as completed`).click();
    await expect(progress(page)).toHaveAttribute('aria-valuenow', '50');
  });

  test('edits a task and shows overdue tasks on the Tasks page', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id);
    const task = await api.createTask(project.id, { dueDate: dateOnly(-3) });
    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: 'Milestones & tasks' }).click();
    await page.getByRole('button', { name: `Edit ${task.title}` }).click();
    const dialog = page.getByRole('dialog', { name: /task/i });
    const renamed = `${task.title} renamed`;
    await dialog.getByLabel('Task title').fill(renamed);
    await dialog.getByLabel('Priority').selectOption('CRITICAL');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText(renamed)).toBeVisible();
    expect((await api.get(`/tasks/${task.id}`)).priority).toBe('CRITICAL');

    await page.goto('/tasks');
    await expect(page.getByRole('heading', { level: 1, name: 'Tasks & Milestones' })).toBeVisible();
    await page.getByPlaceholder(/search/i).first().fill(renamed);
    await expect(page.getByText(renamed)).toBeVisible();
    await expect(page.locator('main')).toContainText(/overdue/i);
  });

  test('task form validation: title required', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id);
    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: 'Milestones & tasks' }).click();
    await page.getByRole('button', { name: 'Add task', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: /task/i });
    await dialog.getByRole('button', { name: 'Add task' }).click();
    await expect(dialog.getByText(/title is required/i)).toBeVisible();
  });
});
