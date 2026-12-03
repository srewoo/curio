import { expect, test } from './fixtures';

test('checking a key swaps the model list to what that key can use', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/index.html`);
  await expect(page.getByText('Welcome to Curio')).toBeVisible();

  const modelSelect = page.locator('select').nth(1);
  await expect(modelSelect.locator('option', { hasText: 'Claude Test 7' })).toHaveCount(0); // built-in list

  await page.getByLabel('API key').fill('sk-ant-test-key-123');
  await page.getByRole('button', { name: 'Check key' }).click();
  await expect(page.getByText('✓ Key works — 2 models available to it.')).toBeVisible();
  await expect(modelSelect.locator('option')).toHaveText(['Claude Sonnet 5', 'Claude Test 7 (price estimated)']);
  await expect(modelSelect).toHaveValue('claude-sonnet-5'); // keeps the known-good default

  await modelSelect.selectOption('claude-test-7');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start learning' }).click();
  await expect(page.locator('input[type="file"]')).toBeAttached(); // reached the home (upload) screen

  // Settings shows the cached live list and the chosen live-only model.
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('select').filter({ has: page.locator('option', { hasText: 'Claude Test 7' }) })).toHaveValue('claude-test-7');
});
