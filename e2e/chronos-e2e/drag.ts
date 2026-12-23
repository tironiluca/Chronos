import type { Locator, Page } from '@playwright/test';

// Drops a Kanban card above another one. By its title, because the middle of a card is a <select>. Not
// with dragTo(), which moves once: entering an element only fires dragenter, and the board listens to
// dragover, which comes with the next move. A person's pointer always sends both.
export async function dragAbove(page: Page, card: Locator, target: Locator): Promise<void> {
  await card.locator('.kanban-card-title').hover();
  await page.mouse.down();
  await target.hover({ position: { x: 40, y: 5 } });
  await target.hover({ position: { x: 41, y: 6 } });
  await page.mouse.up();
}
