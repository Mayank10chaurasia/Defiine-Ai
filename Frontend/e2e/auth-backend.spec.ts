import { test, expect } from '@playwright/test';

test.describe('Define.ai Go Backend + Auth E2E', () => {
  test('Health check, /signup registration, Logout, /login, and /contact persistence', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Verify Go backend health directly through Vite /api proxy
    const healthRes = await request.get('/api/health');
    expect(healthRes.ok()).toBeTruthy();
    const healthJson = await healthRes.json();
    expect(healthJson.status).toBe('ok');
    expect(healthJson.service).toBe('defineai-backend');

    // 2. Open / on desktop and verify Login + Get Started in Navbar
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Primary navigation' });
    await expect(nav.getByRole('button', { name: /^Login$/i })).toBeVisible();
    await expect(nav.getByRole('button', { name: /Get Started/i })).toBeVisible();

    // 3. Navigate to /signup via Get Started & register a new account
    const uniqueEmail = `e2e-candidate-${Date.now()}@define.ai`;
    await nav.getByRole('button', { name: /Get Started/i }).click();
    await expect(page).toHaveURL(/\/signup/);
    await expect(
      page.getByRole('heading', { name: /Create your.*account/i })
    ).toBeVisible();

    await page.getByRole('radio', { name: /Candidate/i }).click();
    await page.locator('#signup-name').fill('E2E Candidate');
    await page.locator('#signup-email').fill(uniqueEmail);
    await page.locator('#signup-password').fill('DefineE2E2026!');
    await page.locator('#signup-confirm-password').fill('DefineE2E2026!');
    await page.getByRole('button', { name: /Create account/i }).click();

    await expect(page).toHaveURL(/\/candidate$/);
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible();
    await expect(page.getByText(/Recommended jobs/i)).toBeVisible();
    await expect(page.getByTestId('auth-user-badge')).toContainText('E2E');

    // 4. Logout & test /login invalid credentials + valid Recruiter login
    await page.getByRole('button', { name: /Log out/i }).click();
    await expect(nav.getByRole('button', { name: /^Login$/i })).toBeVisible();

    await nav.getByRole('button', { name: /^Login$/i }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(
      page.getByRole('heading', { name: /Welcome back/i })
    ).toBeVisible();
    await expect(page.getByRole('radio', { name: /Company \/ HR/i })).toBeVisible();
    await expect(page.getByRole('radio', { name: /Candidate/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Demo Recruiter/i })).toHaveCount(0);

    await page.locator('#login-email').fill('recruiter@define.ai');
    await page.locator('#login-password').fill('WrongPass123!');
    await page.getByRole('button', { name: /^Sign in$/i }).click();
    await expect(page.getByRole('alert')).toContainText(/Invalid email or password/i);

    await page.locator('#login-email').fill('recruiter@define.ai');
    await page.locator('#login-password').fill('DefineRecruiter2026!');
    await page.getByRole('button', { name: /^Sign in$/i }).click();
    await expect(page).toHaveURL(/\/company$/);
    await expect(page.getByRole('heading', { name: /^Dashboard$/i })).toBeVisible();
    await expect(page.getByText(/Applications per Job/i)).toBeVisible();
    await expect(page.getByText(/Interview Status/i)).toBeVisible();
    await expect(page.getByTestId('auth-user-badge')).toContainText('Maya');

    // 4b. Sign in as Candidate with Google OAuth button
    await page.getByRole('button', { name: /Log out/i }).first().click();
    await page.goto('/login');
    await page.getByRole('radio', { name: /^Candidate$/i }).click();
    await page.getByRole('button', { name: /^Google$/i }).click();
    await expect(page).toHaveURL(/\/candidate$/);
    await expect(page.getByTestId('auth-user-badge')).toBeVisible();

    // 5. Submit Contact form to Go backend
    await page.goto('/contact');
    await page.locator('#contact-name').fill('E2E User');
    await page.locator('#contact-email').fill('e2e@define.ai');
    await page.locator('#contact-message').fill('Testing Go contact endpoint.');
    await page.getByRole('button', { name: /Send message/i }).click();
    await expect(page.getByText(/Message received/i)).toBeVisible();

    const unexpectedErrors = consoleErrors.filter(
      (msg) => !msg.includes('status of 401')
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
