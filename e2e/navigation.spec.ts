import { expect, test, uploadFile } from './fixtures';

const CHAPTER = 'Evaporation happens when the sun heats water and the water turns into vapour.\n\nClouds form from droplets.';
const nav = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Navigation' });

test('Back and Home work from any screen', async ({ curio: page }) => {
  await expect(nav(page).getByRole('button', { name: 'Home' })).toBeDisabled(); // already home
  await uploadFile(page, 'water.txt', 'text/plain', Buffer.from(CHAPTER));
  await expect(page.getByText('We will learn about the water cycle.')).toBeVisible();

  // chat → study → settings, then Back twice retraces the path
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'My path' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to chat' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('Tutor style')).toBeVisible();
  await nav(page).getByRole('button', { name: 'Back' }).click();
  await expect(page.getByPlaceholder('Ask about the chapter…')).toBeVisible();
  await nav(page).getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('tab', { name: 'My path' })).toBeVisible();

  // Home from a deep screen, then Alt+← returns
  await nav(page).getByRole('button', { name: 'Home' }).click();
  await expect(page.getByText('View Performance Dashboard')).toBeVisible();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(page.getByRole('tab', { name: 'My path' })).toBeVisible();

  // A submitted quiz is never "Back"-able: Back from results skips it
  await page.getByRole('button', { name: 'Back to chat' }).click();
  await page.getByRole('button', { name: 'Test me' }).click();
  await page.getByRole('button', { name: 'Quiz anyway' }).click(); // nothing learnt yet → soft nudge
  await page.getByText('Heat').first().click();
  await page.getByText('Heat').nth(1).click();
  await page.getByRole('button', { name: 'See my score' }).click();
  await nav(page).getByRole('button', { name: 'Back' }).click();
  await expect(page.getByPlaceholder('Ask about the chapter…')).toBeVisible();
});

test('no Back/Home during first-run setup', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/index.html`);
  await expect(page.getByText('Welcome to Curio')).toBeVisible();
  await expect(nav(page)).toHaveCount(0);
});
