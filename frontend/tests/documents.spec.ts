import { test, expect, toastText } from './support/fixtures';
import { uniq } from './support/data';
import fs from 'node:fs';

test.describe('Documents', () => {
  test('uploads, lists, downloads and deletes a document', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id);
    const name = `${uniq('brief').replace(/\s+/g, '-')}.txt`;
    const content = `Project brief ${Date.now()}\n`;

    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: /^Documents/ }).click();
    await page.getByRole('button', { name: 'Upload document' }).first().click();
    const dialog = page.getByRole('dialog', { name: /upload/i });
    await expect(dialog.getByText(/^Max /)).toBeVisible(); // upload limits have been loaded from the API
    await dialog.locator('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
    await dialog.getByLabel('Category').selectOption({ index: 1 });
    await dialog.getByRole('button', { name: 'Upload', exact: true }).click();
    await toastText(page, 'Document uploaded');
    await expect(page.getByText(name)).toBeVisible();

    const docs = await api.get<any[]>(`/documents?projectId=${project.id}`);
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ originalName: name, mimeType: 'text/plain', size: Buffer.byteLength(content) });

    // download returns the exact bytes
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: new RegExp(`Download.*${name}|^Download$`) }).first().click()]);
    expect(download.suggestedFilename()).toBe(name);
    expect(fs.readFileSync(await download.path(), 'utf8')).toBe(content);

    // delete with confirmation
    await page.getByRole('button', { name: `Delete ${name}` }).click();
    await page.getByRole('dialog', { name: 'Delete document?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(name)).toHaveCount(0);
    expect(await api.get<any[]>(`/documents?projectId=${project.id}`)).toHaveLength(0);
  });

  test('rejects unsupported file types in the browser before uploading', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id);
    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: /^Documents/ }).click();
    await page.getByRole('button', { name: 'Upload document' }).first().click();
    const dialog = page.getByRole('dialog', { name: /upload/i });
    await expect(dialog.getByText(/^Max /)).toBeVisible(); // upload limits have been loaded from the API
    await dialog.locator('input[type=file]').setInputFiles({ name: 'setup.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZ') });
    await expect(dialog.getByText(/file type is not allowed/i)).toBeVisible();
    expect(await api.get<any[]>(`/documents?projectId=${project.id}`)).toHaveLength(0);
  });

  test('rejects an oversized file', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id);
    await page.goto(`/projects/${project.id}`);
    await page.getByRole('button', { name: /^Documents/ }).click();
    await page.getByRole('button', { name: 'Upload document' }).first().click();
    const dialog = page.getByRole('dialog', { name: /upload/i });
    await expect(dialog.getByText(/^Max /)).toBeVisible(); // upload limits have been loaded from the API
    // the test server limits uploads to 1 MB
    await dialog.locator('input[type=file]').setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(1024 * 1024 + 1024) });
    await expect(dialog.getByText(/file is too large \(max 1(\.0)? MB\)/i)).toBeVisible();
    await dialog.getByRole('button', { name: 'Upload', exact: true }).click(); // nothing selected -> still not uploaded
    await expect(dialog.getByText('Choose a file to upload')).toBeVisible();
    expect(await api.get<any[]>(`/documents?projectId=${project.id}`)).toHaveLength(0);
  });

  test('the Documents page lists files uploaded to projects', async ({ page, api }) => {
    const client = await api.createClient();
    const project = await api.createProject(client.id);
    const name = `${uniq('contract').replace(/\s+/g, '-')}.txt`;
    await api.uploadDocument(project.id, name, 'signed contract');
    await page.goto('/documents');
    await expect(page.getByRole('heading', { level: 1, name: 'Documents' })).toBeVisible();
    await page.getByPlaceholder(/search/i).first().fill(name);
    await expect(page.getByText(name)).toBeVisible();
  });
});
