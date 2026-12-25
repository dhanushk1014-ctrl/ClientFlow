import { test, expect, toastText } from './support/fixtures';
import { uniq, uniqEmail } from './support/data';

test.describe('Enquiries, follow-ups and conversion', () => {
  test('validates the enquiry form', async ({ page }) => {
    await page.goto('/enquiries');
    await page.getByRole('button', { name: 'New enquiry' }).click();
    const dialog = page.getByRole('dialog', { name: 'New enquiry' });
    await dialog.getByRole('button', { name: 'Record enquiry' }).click();
    await expect(dialog.getByText(/title is required/i)).toBeVisible();
    await expect(dialog.getByText(/company name is required/i)).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test('creates an enquiry, changes its status, filters, and persists after refresh', async ({ page, api }) => {
    const title = uniq('Website revamp');
    const company = uniq('Prospect');
    await page.goto('/enquiries');
    await page.getByRole('button', { name: 'New enquiry' }).click();
    const dialog = page.getByRole('dialog', { name: 'New enquiry' });
    await dialog.getByLabel('Enquiry title').fill(title);
    await dialog.getByLabel('Company name').fill(company);
    await dialog.getByLabel('Contact person').fill('Karthik R');
    await dialog.getByLabel('Email').fill(uniqEmail('enq'));
    await dialog.getByLabel('Enquiry source').selectOption('REFERRAL');
    await dialog.getByRole('button', { name: 'Record enquiry' }).click();
    await toastText(page, 'Enquiry recorded');

    const search = page.getByPlaceholder(/search/i).first();
    await search.fill(title);
    const row = page.getByRole('row', { name: new RegExp(title) });
    await expect(row).toBeVisible();
    await expect(row).toContainText(company);

    const [saved] = (await api.getFull<{ data: any[] }>(`/enquiries?q=${encodeURIComponent(title)}`)).data;
    expect(saved).toMatchObject({ title, companyName: company, source: 'REFERRAL', status: 'NEW' });

    // change status from the list
    await page.getByLabel(`Status of ${title}`).selectOption('CONTACTED');
    await toastText(page, /status/i);
    await expect.poll(async () => (await api.get(`/enquiries/${saved.id}`)).status).toBe('CONTACTED');

    await page.reload();
    await page.getByPlaceholder(/search/i).first().fill(title);
    await expect(page.getByLabel(`Status of ${title}`)).toHaveValue('CONTACTED');
  });

  test('adds a follow-up to an enquiry and shows it in history and on the follow-ups page', async ({ page, api }) => {
    const enquiry = await api.createEnquiry();
    await page.goto(`/enquiries/${enquiry.id}`);
    await expect(page.getByRole('heading', { level: 1, name: enquiry.title })).toBeVisible();

    await page.getByRole('button', { name: 'Add follow-up' }).click();
    const dialog = page.getByRole('dialog', { name: /follow-up/i });
    await dialog.getByLabel('Communication method').selectOption('PHONE');
    const note = uniq('Discussed scope');
    await dialog.getByLabel('Discussion notes').fill(note);
    await dialog.getByLabel('Next action').fill('Send proposal');
    await dialog.getByRole('button', { name: 'Save follow-up' }).click();
    await toastText(page, 'Follow-up scheduled');

    await expect(page.locator('main')).toContainText(note);
    const list = await api.get<any[]>(`/followups?enquiryId=${enquiry.id}`);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ notes: note, nextAction: 'Send proposal', method: 'PHONE', status: 'PENDING' });

    await page.goto('/follow-ups');
    await page.getByPlaceholder('Search notes, client, enquiry…').fill(note);
    await expect(page.getByRole('row', { name: new RegExp(note) })).toBeVisible();
  });

  test('completes a pending follow-up from the follow-ups page', async ({ page, api }) => {
    const enquiry = await api.createEnquiry();
    const note = uniq('Call back');
    await api.post('/followups', { enquiryId: enquiry.id, followUpDate: new Date(Date.now() + 3600_000).toISOString(), method: 'EMAIL', notes: note });
    await page.goto('/follow-ups');
    await page.getByPlaceholder('Search notes, client, enquiry…').fill(note);
    const row = page.getByRole('row', { name: new RegExp(note) });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Done' }).click();
    const dialog = page.getByRole('dialog', { name: 'Complete follow-up' });
    await dialog.getByLabel('Outcome (optional)').fill('Client agreed to the proposal');
    await dialog.getByRole('button', { name: 'Mark completed' }).click();
    await toastText(page, /complet/i);
    await expect.poll(async () => (await api.get<any[]>(`/followups?enquiryId=${enquiry.id}`))[0].status).toBe('COMPLETED');
  });

  test('converts a confirmed enquiry into a client and prevents a second conversion', async ({ page, api }) => {
    const enquiry = await api.createEnquiry({ status: 'CONFIRMED' });
    await page.goto('/enquiries');
    await page.getByPlaceholder(/search/i).first().fill(enquiry.title);
    await page.getByRole('row', { name: new RegExp(enquiry.title) }).getByRole('button', { name: 'Convert' }).click();
    const dialog = page.getByRole('dialog', { name: 'Convert enquiry to client' });
    await dialog.getByRole('button', { name: 'Convert to client' }).click();
    await toastText(page, `${enquiry.companyName} is now a client`);
    await expect(page).toHaveURL(/\/clients\/[0-9a-f-]+$/);
    await expect(page.getByRole('heading', { level: 1, name: enquiry.companyName })).toBeVisible();

    const converted = await api.get(`/enquiries/${enquiry.id}`);
    expect(converted.clientId).toBeTruthy();
    const clients = await api.get<any[]>(`/clients?q=${encodeURIComponent(enquiry.companyName)}`);
    expect(clients).toHaveLength(1);

    // detail page shows the link and no longer offers conversion
    await page.goto(`/enquiries/${enquiry.id}`);
    await expect(page.getByText(/Converted to client/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Convert to client' })).toHaveCount(0);
  });

  test('only confirmed enquiries can be converted', async ({ page, api }) => {
    const enquiry = await api.createEnquiry({ status: 'NEW' });
    await page.goto('/enquiries');
    await page.getByPlaceholder(/search/i).first().fill(enquiry.title);
    await expect(page.getByRole('row', { name: new RegExp(enquiry.title) })).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(enquiry.title) }).getByRole('button', { name: 'Convert' })).toHaveCount(0);
  });
});
