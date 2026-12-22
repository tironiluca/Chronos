import { test, expect } from '@playwright/test';

// One pass through the app as a new team would make it, against the real API and database.
// Everything it needs it creates, under a code unique to the run, so it works on any database and
// can be repeated. It can't cover approving leave: self-registration only creates Employees.
test('a new organization can sign up, plan a project, track it on a board and request leave', async ({ page }) => {
  const run = Date.now().toString(36).toUpperCase();
  const email = `ada-${run}@example.com`.toLowerCase();
  const password = 'correct-horse-battery';

  await test.step('register the organization and a user, then log in', async () => {
    await page.goto('/register-organization');
    await page.getByLabel('Organization name').fill(`Smoke ${run}`);
    await page.getByLabel('Organization code').fill(run);
    await page.getByRole('button', { name: 'Create organization' }).click();
    const organizationId = await page.locator('.success strong').innerText();

    await page.goto('/register');
    await page.getByLabel('Organization ID').fill(organizationId);
    await page.getByLabel('Display name').fill('Ada');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Register' }).click();

    await page.waitForURL('**/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL('**/leave');
  });

  await test.step('request leave: pending, and only cancellable', async () => {
    await page.getByLabel('From').fill('2030-08-12');
    await page.getByLabel('To', { exact: true }).fill('2030-08-16');
    await page.getByRole('button', { name: 'Request leave' }).click();

    const request = page.locator('.leave-row');
    await expect(request).toContainText('5 days');
    await expect(request).toContainText('Pending');
    await expect(request.getByRole('button')).toHaveText(['Cancel']);
  });

  await test.step('create a project and see its task on the Gantt chart', async () => {
    await page.goto('/projects');
    await page.getByLabel('Name').fill('Line 3 upgrade');
    await page.getByLabel('Code').fill('L3U');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('link', { name: /Line 3 upgrade/ }).click();

    await page.getByLabel('Task name').fill('Install PLC');
    await page.getByLabel('Start date').fill('2030-09-02');
    await page.getByLabel('End date').fill('2030-09-06');
    await page.getByRole('button', { name: 'Add task' }).click();

    await expect(page.locator('.gantt-container svg .bar-wrapper')).toHaveCount(1);
    await expect(page.locator('.gantt-container svg')).toContainText('Install PLC');
  });

  await test.step('link a board to the project and move a card across it', async () => {
    await page.goto('/boards');
    await page.getByLabel('Board name').fill('Sprint 1');
    await page.getByLabel('Linked project').selectOption({ label: 'L3U — Line 3 upgrade' });
    await page.getByRole('button', { name: 'Create board' }).click();

    await page.getByLabel('New card in To Do').fill('Order parts');
    await page.getByRole('button', { name: 'Add card' }).click();
    await page.getByLabel('Move Order parts').selectOption({ label: 'Done' });

    const done = page.locator('.kanban-column').filter({ has: page.getByRole('heading', { name: 'Done' }) });
    await expect(done.locator('.kanban-card')).toContainText('Order parts');
  });

  await test.step('change the password: still signed in, and the new one works', async () => {
    const newPassword = 'staple-battery-horse';
    await page.getByRole('link', { name: 'Change password' }).click();
    await page.getByLabel('Current password').fill(password);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('New password again').fill(newPassword);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByRole('status')).toHaveText('Your password is changed.');

    await page.goto('/leave');
    await expect(page.locator('.leave-row')).toHaveCount(1);
    await page.getByRole('button', { name: 'Log out' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(newPassword);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL('**/leave');
  });
});
