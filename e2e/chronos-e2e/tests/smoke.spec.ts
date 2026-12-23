import { test, expect } from '@playwright/test';
import { dragAbove } from '../drag';

// One pass through the app as a new team would make it, against the real API and database.
// Everything it needs it creates, under a code unique to the run, so it works on any database and
// can be repeated.
test('a new organization can sign up, invite a colleague, plan a project, track it on a board and handle leave', async ({ page: admin, browser, baseURL }) => {
  const run = Date.now().toString(36).toUpperCase();
  const email = `bea-${run}@example.com`.toLowerCase();
  const password = 'correct-horse-battery';

  let link = '';

  await test.step('register an organization: its first Admin is in, and can invite', async () => {
    await admin.goto('/register-organization');
    await admin.getByLabel('Organization name').fill(`Smoke ${run}`);
    await admin.getByLabel('Organization code').fill(run);
    await admin.getByLabel('Your name').fill('Ada');
    await admin.getByLabel('Email').fill(`ada-${run}@example.com`);
    await admin.getByLabel('Password').fill(password);
    await admin.getByRole('button', { name: 'Create organization' }).click();
    await admin.waitForURL('**/invitations');

    await admin.getByLabel('Email').fill(email);
    await admin.getByRole('button', { name: 'Create link' }).click();
    link = await admin.getByLabel(`Link for ${email}`).inputValue();
    await expect(admin.locator('.item-row')).toContainText(email);
  });

  // The colleague, on their own computer.
  const page = await (await browser.newContext({ baseURL })).newPage();

  await test.step('join through the link, which then stops working', async () => {
    await page.goto(link);
    await expect(page.getByRole('heading', { name: `Join Smoke ${run}` })).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue(email);
    await page.getByLabel('Your name').fill('Bea');
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Join' }).click();
    await page.waitForURL('**/leave');
    await expect(page.getByRole('link', { name: 'Invitations' })).toHaveCount(0);

    await admin.reload();
    await expect(admin.getByText('No open invitations')).toBeVisible();
    await admin.goto(link);
    await expect(admin.getByRole('alert')).toContainText('no longer valid');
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

  await test.step('the Admin approves it', async () => {
    await admin.goto('/leave');
    await admin.getByRole('button', { name: 'Approve' }).click();
    await expect(admin.locator('.leave-row')).toContainText('Approved');
    await page.reload();
    await expect(page.locator('.leave-row')).toContainText('Approved');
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
    const titles = page.locator('.kanban-card-title');
    await expect(titles).toHaveText(['Order parts']);
    for (const title of ['Call the supplier', 'Clear the area']) {
      await page.getByLabel('New card in To Do').fill(title);
      await page.getByRole('button', { name: 'Add card' }).click();
      await expect(titles.last()).toHaveText(title);
    }
    await dragAbove(page, page.locator('.kanban-card').last(), page.locator('.kanban-card').first());
    await expect(titles).toHaveText(['Clear the area', 'Order parts', 'Call the supplier']);
    await page.reload();
    await expect(titles).toHaveText(['Clear the area', 'Order parts', 'Call the supplier']);
    for (const title of ['Call the supplier', 'Clear the area']) {
      await page.getByRole('button', { name: `Rename or delete ${title}` }).click();
      await page.getByRole('button', { name: `Delete ${title}` }).click();
      await page.getByRole('button', { name: `Delete ${title}` }).click();
      await expect(titles.filter({ hasText: title })).toHaveCount(0);
    }
    await page.getByLabel('Move Order parts').selectOption({ label: 'Done' });

    const done = page.locator('.kanban-column').filter({ has: page.getByRole('heading', { name: 'Done' }) });
    await expect(done.locator('.kanban-card')).toContainText('Order parts');
  });

  await test.step('correct a name, and delete a card, an empty column and a task', async () => {
    await page.getByRole('button', { name: 'Rename or delete Order parts' }).click();
    await page.getByLabel('New name for Order parts').fill('Order spare parts');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.kanban-card-title')).toHaveText('Order spare parts');

    for (const name of ['Order spare parts', 'In Progress']) {
      await page.getByRole('button', { name: `Rename or delete ${name}` }).click();
      await page.getByRole('button', { name: `Delete ${name}`, exact: true }).click();
      await page.getByRole('button', { name: `Delete ${name}`, exact: true }).click();
    }
    await expect(page.locator('.kanban-card')).toHaveCount(0);
    await expect(page.locator('.kanban-column h3')).toHaveText(['To Do', 'Done']);

    await page.getByRole('link', { name: /Gantt: L3U/ }).click();
    await page.locator('.task-name').click();
    await page.getByLabel('New name for Install PLC').fill('Install controller');
    await page.getByRole('button', { name: 'Rename' }).click();
    await expect(page.locator('.gantt-container svg')).toContainText('Install controller');

    await page.getByRole('button', { name: 'Delete Install controller' }).click();
    await page.getByRole('button', { name: 'Delete Install controller' }).click();
    await expect(page.getByText('No tasks yet')).toBeVisible();
  });

  await test.step('close a project, which only an Admin can delete', async () => {
    await page.getByRole('button', { name: 'Edit project' }).click();
    await page.getByLabel('Project name').fill('Line 3 rebuild');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('L3U — Line 3 rebuild');
    await page.getByLabel('Starts on').fill('2026-01-05');
    await page.getByRole('button', { name: 'Save date' }).click();
    await expect(page.locator('.page-subtitle')).toContainText(/starts (5 Jan|Jan 5),? 2026/);
    await page.getByRole('button', { name: 'Start project' }).click();
    await page.getByRole('button', { name: 'Put on hold' }).click();
    await expect(page.locator('.page-subtitle')).toContainText('On hold');
    await page.getByRole('button', { name: 'Resume project' }).click();
    await page.getByRole('button', { name: 'Complete project' }).click();
    await expect(page.locator('.page-subtitle')).toContainText('Completed');
    await expect(page.getByRole('button', { name: 'Reopen project' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Delete/ })).toHaveCount(0);

    await admin.goto('/projects');
    await admin.getByRole('link', { name: /Line 3 rebuild/ }).click();
    await admin.getByRole('button', { name: 'Edit project' }).click();
    await admin.getByRole('button', { name: 'Delete Line 3 rebuild' }).click();
    await expect(admin.getByRole('alert')).toHaveText('Delete this project? Its board stays, on its own.');
    await admin.getByRole('button', { name: 'Delete Line 3 rebuild' }).click();
    await expect(admin.getByText('No projects yet')).toBeVisible();

    await page.goto('/boards');
    await expect(page.locator('.board-title h2')).toHaveText('Sprint 1');
    await expect(page.locator('.gantt-link')).toHaveCount(0);
  });

  await test.step('an expired token is renewed without anyone noticing, and logging out reaches every tab', async () => {
    await admin.goto('/leave');
    await admin.evaluate(() => {
      const session = JSON.parse(localStorage.getItem('chronos.session')!);
      localStorage.setItem('chronos.session', JSON.stringify({ ...session, token: 'expired', expiresAtUtc: '2020-01-01T00:00:00Z' }));
    });
    await admin.reload();
    await expect(admin.locator('.leave-row')).toContainText('Approved');

    const secondTab = await admin.context().newPage();
    await secondTab.goto('/projects');
    await secondTab.getByRole('button', { name: 'Log out' }).click();
    await admin.waitForURL('**/login');
    await secondTab.waitForLoadState('networkidle');
    expect((await admin.request.post('/api/auth/refresh')).status()).toBe(401);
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
