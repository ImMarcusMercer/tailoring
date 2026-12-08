import { test, expect } from '@playwright/test';
import { seedState } from '../lib/shop';
import { mkdir } from 'node:fs/promises';

test('notification dialog supports read, dismiss, restore, navigation and browser persistence', async ({ page }) => {
  const state = seedState();
  state.inventory_items = [];
  state.orders = state.orders.slice(0, 2).map(order => ({ ...order, status: 'confirmed', due_date: '2020-01-01' }));
  expect(state.orders).toHaveLength(2);
  await page.goto('/designs');
  await page.evaluate(state => localStorage.setItem('salapang-tailors-shop-v3', JSON.stringify(state)), state);
  await page.reload();
  const trigger = page.getByRole('button', { name: 'Notifications, 2 unread' });
  await expect(trigger).toBeVisible();
  const before = await page.getByRole('heading', { name: 'Design catalog' }).boundingBox();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Notifications', exact: true });
  await expect(dialog).toBeVisible();
  expect(await page.getByRole('heading', { name: 'Design catalog' }).boundingBox()).toEqual(before);
  await dialog.getByRole('button', { name: 'Mark all as read', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Notifications, 0 unread' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Unread', exact: true }).click();
  await expect(dialog).toContainText("You're all caught up");
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Notifications, 0 unread' })).toBeFocused();
  await page.reload();
  await page.getByRole('button', { name: 'Notifications, 0 unread' }).click();
  await dialog.getByRole('button', { name: 'All', exact: true }).click();
  await dialog.getByRole('button', { name: 'Mark as unread', exact: true }).first().click();
  await dialog.getByRole('button', { name: 'Dismiss', exact: true }).first().click();
  await expect(dialog.locator('article')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Dismiss all', exact: true }).click();
  await expect(dialog).toContainText('No active notifications');
  await dialog.getByRole('button', { name: 'Dismissed', exact: true }).click();
  await expect(dialog.locator('article')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Restore all', exact: true }).click();
  await dialog.getByRole('button', { name: 'All', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await mkdir('artifacts/notifications', { recursive: true });
  await page.screenshot({ path: 'artifacts/notifications/mobile-dialog.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: 'artifacts/notifications/desktop-dialog.png' });
  await dialog.getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`/orders/${state.orders[0].id}`));
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Notifications, 0 unread' })).toBeVisible();
});

test('resolved alerts reset, other accounts stay isolated and storage failures are visible', async ({ page }) => {
  const state = seedState();
  state.inventory_items = [];
  state.orders = state.orders.slice(0, 1).map(order => ({ ...order, status: 'confirmed', due_date: '2020-01-01' }));
  const notification = `order:${state.orders[0].id}:2020-01-01`;
  await page.goto('/designs');
  await page.evaluate(({ state, notification }) => {
    localStorage.setItem('salapang-tailors-shop-v3', JSON.stringify(state));
    localStorage.setItem('quijada-notifications-v1:live:another-account:customer', JSON.stringify({ [notification]: { read: true, dismissed: true } }));
  }, { state, notification });
  await page.reload();
  await page.getByRole('button', { name: 'Notifications, 1 unread' }).click();
  const dialog = page.getByRole('dialog', { name: 'Notifications', exact: true });
  await dialog.getByRole('button', { name: 'Dismiss', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.evaluate(state => {
    const resolved = structuredClone(state);
    resolved.orders[0].status = 'completed';
    localStorage.setItem('salapang-tailors-shop-v3', JSON.stringify(resolved));
  }, state);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Notifications, 0 unread' })).toBeVisible();
  await page.evaluate(state => localStorage.setItem('salapang-tailors-shop-v3', JSON.stringify(state)), state);
  await page.reload();
  await page.getByRole('button', { name: 'Notifications, 1 unread' }).click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.startsWith('quijada-notifications-')) throw new DOMException('Storage blocked', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await dialog.getByRole('button', { name: 'Mark all as read', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('could not be saved');
  await expect(page.getByRole('button', { name: 'Notifications, 1 unread' })).toBeVisible();
});
