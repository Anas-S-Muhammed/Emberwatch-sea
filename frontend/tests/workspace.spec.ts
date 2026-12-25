import {test, expect} from '@playwright/test';

test('demo loads real map layers and filters reconcile', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByText('DEMO DATA', {exact: true})).toBeVisible();
  await expect(page.locator('.metric-value').first()).toHaveText('1,680');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  // Place labels are added only after the map's layers have loaded, so a blank map fails here.
  await expect(page.locator('.map-place')).toHaveCount(10);
  await page.getByLabel('Country', {exact: true}).selectOption('Malaysia');
  await expect(page.locator('.metric-value').first()).toHaveText('195');
  await page.locator('.zone-row').first().click();
  await expect(page.getByLabel('Selected cell details')).toContainText('Malaysia');
  await page.getByRole('button', {name: 'H3 scores', exact: true}).click();
  await expect(page.getByRole('button', {name: 'H3 scores', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', {name: 'Population', exact: true}).click();
  await page.getByRole('button', {name: 'Close cell inspector'}).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Export zones'}).click();
  expect((await download).suggestedFilename()).toBe('emberwatch-demo-zones.csv');
  await page.getByRole('button', {name: 'Ranked zones', exact: true}).click();
  await expect(page.locator('tbody tr').first()).toContainText('Malaysia');
  expect(errors).toEqual([]);
});

test('empty states and methodology are accessible', async ({page}) => {
  await page.goto('/');
  await page.getByLabel('Country', {exact: true}).selectOption('Singapore');
  await expect(page.getByText('No detections in this selection')).toBeVisible();
  await page.getByRole('button', {name: 'Reset filters', exact: true}).click();
  await expect(page.locator('.metric-value').first()).toHaveText('1,680');
  await page.getByRole('button', {name: 'Methodology', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Know what the map is telling you.'})).toBeVisible();
});

test('mobile has no document overflow and exposes controls', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  await expect(page.getByText('DEMO DATA', {exact: true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByLabel('Country', {exact: true})).toBeVisible();
});

test('backend error is explicit and does not fabricate results', async ({page}) => {
  await page.route('**/api/v1/explore?*', route => route.fulfill({status: 503, contentType: 'application/json', body: JSON.stringify({detail: 'Backend unavailable for test'})}));
  await page.goto('/');
  // Next.js adds its own empty alert region, so pick the one with the message.
  await expect(page.getByRole('alert').filter({hasText: 'Backend unavailable for test'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Export zones'})).toBeDisabled();
});
