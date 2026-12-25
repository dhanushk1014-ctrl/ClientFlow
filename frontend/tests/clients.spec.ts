import { test, expect, toastText } from './support/fixtures';
import { uniq, uniqEmail } from './support/data';

test.describe('Clients', () => {
  test('validates the add-client form and shows field errors', async ({ page }) => {
    await page.goto('/clients');
    await page.getByRole('button', { name: 'Add client' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add client' });
    await dialog.getByRole('button', { name: 'Add client' }).click();
    await expect(dialog.getByText('Company name is required')).toBeVisible();
    await expect(dialog.getByText('Contact person is required')).toBeVisible();
    await expect(dialog.getByText('Email is required')).toBeVisible();

    await dialog.getByLabel('Email').fill('not-an-email');
    await dialog.getByRole('button', { name: 'Add client' }).click();
    await expect(dialog.getByText('Enter a valid email address')).toBeVisible();
    await expect(dialog).toBeVisible(); // nothing was submitted
  });

  test('creates, edits, archives and restores a client; UI matches the API', async ({ page, api }) => {
    const company = uniq('Acme');
    const email = uniqEmail('acme');
    await page.goto('/clients');

    // create
    await page.getByRole('button', { name: 'Add client' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add client' });
    await dialog.getByLabel('Company name').fill(company);
    await dialog.getByLabel('Contact person').fill('Priya Nair');
    await dialog.getByLabel('Email').fill(email);
    await dialog.getByLabel('Phone').fill('+91 98765 43210');
    await dialog.getByLabel('Location').fill('Chennai');
    await dialog.getByRole('button', { name: 'Add client' }).click();
    await toastText(page, 'Client added');
    await expect(dialog).toBeHidden();

    // appears in the list (search) and matches the database record
    await page.getByPlaceholder('Search company, contact, email, phone…').fill(company);
    const row = page.getByRole('row', { name: new RegExp(company) });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Priya Nair');
    const saved = (await api.getFull<{ data: any[] }>(`/clients?q=${encodeURIComponent(company)}`)).data;
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ companyName: company, contactPerson: 'Priya Nair', email: email.toLowerCase(), location: 'Chennai', status: 'ACTIVE' });

    // persists after refresh
    await page.reload();
    await page.getByPlaceholder('Search company, contact, email, phone…').fill(company);
    await expect(page.getByRole('row', { name: new RegExp(company) })).toBeVisible();

    // edit
    await page.getByRole('button', { name: `Edit ${company}` }).click();
    const edit = page.getByRole('dialog', { name: 'Edit client' });
    await expect(edit.getByLabel('Company name')).toHaveValue(company);
    await edit.getByLabel('Contact person').fill('Priya Nair-Menon');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await toastText(page, 'Client updated');
    await expect(page.getByRole('row', { name: new RegExp(company) })).toContainText('Priya Nair-Menon');
    expect((await api.get<any[]>(`/clients?q=${encodeURIComponent(company)}`))[0].contactPerson).toBe('Priya Nair-Menon');

    // archive (cancel first, then confirm)
    await page.getByRole('button', { name: `Archive ${company}` }).click();
    const confirm = page.getByRole('dialog', { name: 'Archive client?' });
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toBeHidden();
    await page.getByRole('button', { name: `Archive ${company}` }).click();
    await page.getByRole('dialog', { name: 'Archive client?' }).getByRole('button', { name: 'Archive' }).click();
    await toastText(page, 'Client archived');
    expect((await api.get<any[]>(`/clients?q=${encodeURIComponent(company)}`))[0].status).toBe('ARCHIVED');

    // filter by status
    await page.getByLabel('All statuses').selectOption('ARCHIVED');
    await expect(page.getByRole('row', { name: new RegExp(company) })).toBeVisible();
    await page.getByLabel('All statuses').selectOption('ACTIVE');
    await expect(page.getByRole('row', { name: new RegExp(company) })).toHaveCount(0);

    // restore
    await page.getByLabel('All statuses').selectOption('ARCHIVED');
    await page.getByRole('button', { name: `Restore ${company}` }).click();
    await page.getByRole('dialog', { name: 'Restore client?' }).getByRole('button', { name: 'Restore' }).click();
    await toastText(page, 'Client restored');
    expect((await api.get<any[]>(`/clients?q=${encodeURIComponent(company)}`))[0].status).toBe('ACTIVE');
  });

  test('rejects a duplicate client with an error toast and keeps the form open', async ({ page, api }) => {
    const existing = await api.createClient();
    await page.goto('/clients');
    await page.getByRole('button', { name: 'Add client' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add client' });
    await dialog.getByLabel('Company name').fill(existing.companyName);
    await dialog.getByLabel('Contact person').fill('Someone Else');
    await dialog.getByLabel('Email').fill(existing.email);
    await dialog.getByRole('button', { name: 'Add client' }).click();
    await expect(page.getByText(/already exists/i).first()).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test('search shows an empty state for no matches and clears with "Clear filters"', async ({ page, api }) => {
    const c = await api.createClient();
    await page.goto('/clients');
    await page.getByPlaceholder('Search company, contact, email, phone…').fill(`no-such-company-${Date.now()}`);
    await expect(page.getByText('No clients match your filters')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await page.getByPlaceholder('Search company, contact, email, phone…').fill(c.companyName);
    await expect(page.getByRole('row', { name: new RegExp(c.companyName) })).toBeVisible();
  });

  test('client detail page opens from the list and shows the client data', async ({ page, api }) => {
    const c = await api.createClient({ location: 'Madurai' });
    await page.goto('/clients');
    await page.getByPlaceholder('Search company, contact, email, phone…').fill(c.companyName);
    await page.getByRole('row', { name: new RegExp(c.companyName) }).click();
    await expect(page).toHaveURL(new RegExp(`/clients/${c.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: c.companyName })).toBeVisible();
    await expect(page.locator('main')).toContainText('Madurai');
  });
});
