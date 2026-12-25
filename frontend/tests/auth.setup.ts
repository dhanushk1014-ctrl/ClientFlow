import { test as setup, expect } from '@playwright/test';
import { requireCredentials } from './support/testEnv';

setup('log in once and store the session', async ({ page }) => {
  const { email, password } = requireCredentials();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await page.context().storageState({ path: 'tests/.auth/admin.json' });
});
