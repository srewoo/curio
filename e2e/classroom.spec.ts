import { expect, test, uploadFile } from './fixtures';

// Ideas borrowed (and rebuilt) from classroom LMSs: test-date pacing, badges,
// certificates, teacher helper, class results, dark mode.

const CHAPTER = [
  'The Water Cycle',
  'Evaporation happens when the sun heats water in rivers, lakes and oceans and the water turns into vapour.',
  'Condensation happens when water vapour cools high in the sky and forms tiny droplets that make clouds.',
].join('\n\n');

async function openChapter(page: import('@playwright/test').Page): Promise<void> {
  await uploadFile(page, 'water-cycle.txt', 'text/plain', Buffer.from(CHAPTER));
  await expect(page.getByText('We will learn about the water cycle.')).toBeVisible();
}

const inDays = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('a test date plans the pace, and finishing a lesson earns a badge', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await page.getByLabel('Test date').fill(inDays(5));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/On track! The test is in 5 days/)).toBeVisible();

  await page.getByRole('button', { name: 'Start the lesson' }).click();
  for (const label of ['Next idea', 'Finish']) {
    await page.getByRole('button', { name: "I'm ready for a question" }).click();
    await page.getByRole('button', { name: 'The sun’s heat' }).click();
    await page.getByRole('button', { name: label }).click();
  }
  await expect(page.getByText('New badge: First lesson')).toBeVisible();
});

test('teacher helper drafts questions; a student hands in results; the teacher sees a class summary', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await page.getByRole('tab', { name: 'Questions' }).click();

  // Teacher drafts and keeps questions, then makes a pack.
  await page.getByRole('button', { name: 'Draft questions' }).click();
  await expect(page.getByText('Usual mistake: Thinking the ground soaks it all up')).toBeVisible();
  await page.getByRole('button', { name: 'Add 2 to this chapter\'s questions' }).click();
  const [packDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save teacher pack' }).click()]);
  const fs = await import('node:fs/promises');
  const pack = await fs.readFile((await packDl.path())!, 'utf8');

  // Student opens the pack, answers, saves a results file.
  await page.getByLabel('Open a teacher pack').setInputFiles({ name: 'pack.json', mimeType: 'application/json', buffer: Buffer.from(pack) });
  await page.getByRole('button', { name: "Start the teacher's questions" }).click();
  await page.getByText('The ground drinks it all').click(); // wrong
  await page.getByRole('textbox').last().fill('Vapour cools into droplets.');
  await page.getByRole('button', { name: 'See my score' }).click();
  await page.getByLabel('Nickname for your teacher').fill('asha@school.org');
  await expect(page.getByText('Use letters only')).toBeVisible();
  await page.getByLabel('Nickname for your teacher').fill('Asha');
  const [resDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save results file' }).click()]);
  const results = await fs.readFile((await resDl.path())!, 'utf8');
  expect(results).not.toContain('Vapour cools into droplets');

  // Teacher opens everyone's results.
  await page.getByRole('button', { name: 'Back to chat' }).last().click();
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await page.getByRole('tab', { name: 'Questions' }).click();
  await page.getByLabel("Open students' results files").setInputFiles([{ name: 'asha.json', mimeType: 'application/json', buffer: Buffer.from(results) }]);
  await expect(page.getByRole('cell', { name: 'Asha' })).toBeVisible();
  await expect(page.getByText(/· 1 students/)).toBeVisible();
  await expect(page.getByText('Missed by Asha').first()).toBeVisible();
});

test('the theme can be switched to dark', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Dark' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(21, 20, 18)');
});
