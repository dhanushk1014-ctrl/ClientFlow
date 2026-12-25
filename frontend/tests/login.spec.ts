import { test, expect } from './support/fixtures';
import { requireCredentials } from './support/testEnv';

// These tests start logged out (project "anonymous").
test.describe('Login and logout', () => {
  test('opens the login page and shows the form', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  test('protected pages redirect to the login page when logged out', async ({ page }) => {
    for (const path of ['/', '/clients', '/projects/anything', '/reports']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('shows validation messages for empty fields', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Email is required')).toBeVisible();
    await expect(page.getByText('Password is required')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('rejects wrong credentials with an error message and stays on the page', async ({ page }) => {
    const { email } = requireCredentials();
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('definitely-not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText(/invalid email or password/i);
    await expect(page).toHaveURL(/\/login/);
    expect(await page.evaluate(() => localStorage.getItem('clientflow_token'))).toBeNull();
  });

  test('logs in, loads the dashboard, survives a refresh, and logs out', async ({ page }) => {
    const { email, password } = requireCredentials();
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    await expect(page).not.toHaveURL(/login/);

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();

    await page.getByRole('button', { name: 'Logout' }).first().click();
    await expect(page).toHaveURL(/\/login/);
    expect(await page.evaluate(() => localStorage.getItem('clientflow_token'))).toBeNull();

    await page.goto('/clients');
    await expect(page).toHaveURL(/\/login/);
  });

  test('an invalid or tampered token sends the user back to the login page', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(() => localStorage.setItem('clientflow_token', 'not.a.valid.token'));
    await page.goto('/clients');
    await expect(page).toHaveURL(/\/login/);
  });
});
