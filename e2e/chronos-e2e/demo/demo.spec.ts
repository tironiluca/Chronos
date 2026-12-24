import { expect, test as base } from '@playwright/test';
import { dragAbove } from '../drag';

// Fails on anything a visitor's console would show, and on any request that leaves the page: the demo
// has no server to answer it.
const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' && !message.location().url.includes('fonts.g')) problems.push(message.text());
      });
      page.on('request', (request) => {
        if (new URL(request.url()).pathname.includes('/api/')) problems.push(`Real request: ${request.url()}`);
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true }
  ]
});

test('the landing page leads to the demo, the API reference and working images', async ({ page }) => {
  await page.goto('./');
  await page.locator('img').evaluateAll((images: HTMLImageElement[]) =>
    Promise.all(images.map((image) => { image.loading = 'eager'; return image.decode(); })));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  for (const link of await page.locator('a').evaluateAll((links: HTMLAnchorElement[]) => links.map((a) => a.href)))
    if (link.startsWith('http://localhost')) expect((await page.request.get(link)).status(), link).toBe(200);

  await page.getByRole('link', { name: 'Try the demo' }).click();
  await expect(page.getByRole('heading', { name: 'Leave', exact: true })).toBeVisible();
});

const pages: [route: string, content: string][] = [
  ['leave', 'Request leave'],
  ['availability', 'Ada Keller'],
  ['group-leave', 'Birch Logistics'],
  ['projects', 'Line 3 upgrade'],
  ['projects/prj-l3u/gantt', 'Commissioning tests'],
  ['boards', 'Panel 2 wiring'],
  ['project-load', 'Warehouse move'],
  ['departments', 'Automation'],
  ['invitations', 'iris@example.com'],
  ['change-password', 'New password again']
];

for (const [route, content] of pages) {
  test(`${route} opens from its own address`, async ({ page }) => {
    await page.goto(`demo/#/${route}`);
    await expect(page.locator('main').getByText(content).filter({ visible: true }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('what you see and may do follows the person you pick', async ({ page }) => {
  await page.goto('demo/#/leave');
  await expect(page.getByRole('button', { name: 'Approve' }).first()).toBeVisible();
  await expect(page.locator('a[href$="/group-leave"]').first()).toBeAttached();

  const box = page.getByRole('complementary', { name: 'About this demo' });
  if (!(await box.getByLabel('Signed in as').isVisible())) await box.getByText('Demo', { exact: true }).click();
  await box.getByLabel('Signed in as').selectOption({ label: 'Cleo Marsh (Employee)' });

  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancel' }).first()).toBeVisible();
  await expect(page.locator('a[href$="/group-leave"]')).toHaveCount(0);
});

test('a change shows on other pages and is gone after a reload', async ({ page }) => {
  await page.goto('demo/#/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Name').fill('Paint shop');
  await page.getByLabel('Code').fill('PNT');
  await page.getByLabel(/start/i).fill('2027-01-04');
  await page.getByRole('button', { name: /create/i }).click();
  await expect(page.locator('main').getByText('Paint shop')).toBeVisible();

  await page.goto('demo/#/project-load');
  await expect(page.locator('main').getByText('PNT').first()).toBeVisible();

  await page.reload();
  await expect(page.locator('main').getByText('Warehouse move')).toBeVisible();
  await expect(page.locator('main').getByText('PNT')).toHaveCount(0);
});

test('a deleted task leaves its card without the link, and a deleted board opens the next one', async ({ page }) => {
  await page.goto('demo/#/projects/prj-l3u/gantt');
  const task = page.locator('.task-editor').filter({ has: page.locator('.task-name', { hasText: /^Install PLC$/ }) });
  await task.locator('.task-name').click();
  await task.getByRole('button', { name: 'Delete Install PLC' }).click();
  await expect(task.getByRole('alert')).toContainText('will no longer depend on it');
  await task.getByRole('button', { name: 'Delete Install PLC' }).click();
  await expect(page.locator('.task-name', { hasText: /^Install PLC$/ })).toHaveCount(0);
  await expect(page.locator('.gantt-container svg')).not.toContainText('Install PLC');

  await page.getByRole('link', { name: /Open board/ }).first().click();
  const card = page.locator('.kanban-card').filter({ hasText: 'Order spare I/O modules' });
  await expect(card).toBeVisible();
  await expect(card.locator('.kanban-card-task')).toHaveCount(0);

  await page.getByRole('button', { name: 'Rename or delete Line 3 sprint' }).click();
  await page.getByRole('button', { name: 'Delete Line 3 sprint' }).click();
  await page.getByRole('button', { name: 'Delete Line 3 sprint' }).click();
  await expect(page.locator('.board-title h2')).toHaveText('Operations');
  await expect(page.locator('.chip')).toHaveText(['Operations', 'Warehouse move']);
  await expect(page).not.toHaveURL(/boardId/);
});

test('cards are put in order by dragging, or with the list on the card', async ({ page, isMobile }) => {
  await page.goto('demo/#/boards?boardId=brd-l3u');
  const column = (name: string) => page.locator('.kanban-column').filter({ has: page.getByRole('heading', { name }) });
  const titles = (name: string) => column(name).locator('.kanban-card-title');
  const [parts, crane, checklist] = ['Order spare I/O modules', 'Book the crane for frame delivery', 'Write operator checklist'];
  await expect(titles('To Do')).toHaveText([parts, crane, checklist]);
  await expect(page.getByText('↳ Install PLC')).toBeVisible(); // the task names come later, and push the cards down

  // Twice from the keyboard: the focus stays with the card.
  const move = page.getByLabel(`Move ${checklist}`);
  await move.focus();
  await move.selectOption({ label: 'Up' });
  await expect(titles('To Do')).toHaveText([parts, checklist, crane]);
  await expect(move).toBeFocused();
  await move.selectOption({ label: 'Up' });
  await expect(titles('To Do')).toHaveText([checklist, parts, crane]);
  if (isMobile) return; // a phone has no mouse to drag with

  const card = (title: string) => page.locator('.kanban-card').filter({ has: page.getByText(title, { exact: true }) });
  await dragAbove(page, card(crane), card(checklist));
  await expect(titles('To Do')).toHaveText([crane, checklist, parts]);
  await dragAbove(page, card(crane), card('Weld frame B'));
  await expect(titles('To Do')).toHaveText([checklist, parts]);
  await expect(titles('In Progress')).toHaveText(['Panel 2 wiring', crane, 'Weld frame B']);
});

test('a project can be put on hold, cancelled and given another start date', async ({ page }) => {
  await page.goto('demo/#/projects/prj-l3u/gantt');
  const status = page.locator('.page-subtitle .badge');
  await page.getByRole('button', { name: 'Edit project' }).click();
  for (const [button, shown] of [['Put on hold', 'On hold'], ['Resume project', 'Active'], ['Cancel project', 'Cancelled'], ['Reopen project', 'Active']]) {
    await page.getByRole('button', { name: button }).click();
    await expect(status).toHaveText(shown);
  }

  await page.getByLabel('Starts on').fill('2026-01-05');
  await page.getByRole('button', { name: 'Save date' }).click();
  await expect(page.locator('.page-subtitle')).toContainText(/starts (5 Jan|Jan 5),? 2026/);
  await expect(page.getByRole('button', { name: 'Save date' })).toBeDisabled();
});

test('an Admin completes a project and deletes another, whose board stays', async ({ page }) => {
  await page.goto('demo/#/projects/prj-l3u/gantt');
  await page.getByRole('button', { name: 'Edit project' }).click();
  await page.getByRole('button', { name: 'Complete project' }).click();
  await expect(page.locator('.page-subtitle')).toContainText('Completed');
  await expect(page.locator('.page-subtitle')).toContainText('ended');

  await page.goto('demo/#/projects/prj-whm/gantt');
  await page.getByRole('button', { name: 'Edit project' }).click();
  await page.getByRole('button', { name: 'Delete Warehouse move' }).click();
  await page.getByRole('button', { name: 'Delete Warehouse move' }).click();
  await expect(page.locator('.project-name')).toHaveText(['Energy monitoring', 'Line 3 upgrade']);
  await expect(page.locator('.badge-completed')).toHaveCount(1);

  await page.goto('demo/#/boards?boardId=brd-whm');
  await expect(page.locator('.board-title h2')).toHaveText('Warehouse move');
  await expect(page.locator('.gantt-link')).toHaveCount(0);
});

test('an Admin invites a new colleague and withdraws the invitation', async ({ page }) => {
  await page.goto('demo/#/invitations');
  await page.getByLabel('Email').fill('jon@example.com');
  await page.getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByLabel('Link for jon@example.com')).toHaveValue(/\/Chronos\/demo\/#\/register#/);
  await expect(page.locator('.item-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Withdraw jon@example.com' }).click();
  await expect(page.locator('.item-row')).toHaveCount(1);
});

test('a visitor who comes back much later is still the person they picked', async ({ page }) => {
  await page.goto('demo/#/leave');
  await expect(page.getByRole('button', { name: 'Approve' }).first()).toBeVisible();
  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('chronos.session')!);
    const cleo = { ...session, token: session.token.replace(session.userId, 'cleo'), userId: 'cleo', expiresAtUtc: '2020-01-01T00:00:00Z' };
    localStorage.setItem('chronos.session', JSON.stringify(cleo));
  });

  await page.reload();

  await expect(page.locator('.leave-row').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
});
