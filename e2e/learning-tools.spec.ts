import type { Route } from '@playwright/test';
import { expect, test, uploadFile } from './fixtures';
import { LESSON_TEXT, mockAnthropic, STORYBOARD, TRANSLATION, TUTOR_ANSWER } from './mock-provider';

const CHAPTER = [
  'The Water Cycle',
  'Evaporation happens when the sun heats water in rivers, lakes and oceans and the water turns into vapour.',
  'Condensation happens when water vapour cools high in the sky and forms tiny droplets that make clouds.',
].join('\n\n');

async function openChapter(page: import('@playwright/test').Page): Promise<void> {
  await uploadFile(page, 'water-cycle.txt', 'text/plain', Buffer.from(CHAPTER));
  await expect(page.getByText('We will learn about the water cycle.')).toBeVisible();
}

test('study: learning path shows goals in order and recommends the first step', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await page.getByRole('tab', { name: 'My path' }).click();
  await expect(page.getByText('I can explain how the sun makes water evaporate')).toBeVisible();
  await expect(page.getByText('Builds on: Evaporation')).toBeVisible();
  await expect(page.getByText('Next on your path.')).toBeVisible();
  await page.getByRole('button', { name: 'Learn it' }).click();
  await expect(page.getByText(TUTOR_ANSWER.split(' [p.')[0]!)).toBeVisible();
});

test('study: guided lesson teaches, checks, re-teaches a miss, and awards stars', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Lesson' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Start the lesson' }).click();
  await expect(page.getByText(LESSON_TEXT.split(' [p.')[0]!)).toBeVisible();
  await expect(page.getByText('Idea 1 of 2')).toBeVisible();

  await page.getByRole('button', { name: "I'm ready for a question" }).click();
  await page.getByRole('button', { name: 'The moon' }).click(); // miss → re-teach
  await page.getByRole('button', { name: 'Explain it another way' }).click();
  await expect(page.getByText('Idea 1 of 2 · another way')).toBeVisible();
  await page.getByRole('button', { name: "I'm ready for a question" }).click();
  await page.getByRole('button', { name: 'The sun’s heat' }).click();
  await page.getByRole('button', { name: 'Next idea' }).click();

  await expect(page.getByText('Idea 2 of 2')).toBeVisible();
  await page.getByRole('button', { name: "I'm ready for a question" }).click();
  await page.getByRole('button', { name: 'The sun’s heat' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('Lesson finished!')).toBeVisible();
  await expect(page.getByText('You got 2 of 2 ideas.', { exact: false })).toBeVisible();
  await expect(page.getByLabel('3 stars').first()).toBeVisible(); // 1 (after re-teach) + 2 (first time)
});

test('chat: hint-first keeps the full answer locked until the child has a go', async ({ curio: page }) => {
  await openChapter(page);
  const ask = async (t: string): Promise<void> => {
    await page.getByPlaceholder('Ask about the chapter…').fill(t);
    await page.keyboard.press('Enter');
  };
  await ask('Solve 2x + 3 = 11');
  await expect(page.getByText('Your tries: 0 of 2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Full answer unlocks after one try' })).toBeDisabled();
  await ask('is it x = 5?');
  await expect(page.getByText('Your tries: 1 of 2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show me the full answer' })).toBeEnabled();
});

test('study: a teacher pack exports from one chapter and imports as a practice quiz', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Test me' }).click();
  await page.getByRole('button', { name: 'Quiz anyway' }).click();
  await page.getByText('Heat').first().click();
  await page.getByText('Heat').nth(1).click();
  await page.getByRole('button', { name: 'See my score' }).click();
  await page.getByRole('button', { name: 'Back to chat' }).last().click();
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await page.getByRole('tab', { name: 'Questions' }).click();

  await page.getByPlaceholder(/Optional message for students/).fill('Finish by Friday');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save teacher pack' }).click()]);
  expect(download.suggestedFilename()).toBe('water-cycle.curio-pack.json');
  const fs = await import('node:fs/promises');
  const packJson = await fs.readFile((await download.path())!, 'utf8');
  expect(JSON.parse(packJson)).toMatchObject({ format: 'curio-teacher-pack', note: 'Finish by Friday' });

  await page.getByLabel('Open a teacher pack').setInputFiles({ name: 'pack.json', mimeType: 'application/json', buffer: Buffer.from(packJson) });
  await expect(page.getByText('From your teacher: Finish by Friday')).toBeVisible();
  await page.getByRole('button', { name: "Start the teacher's questions" }).click();
  await expect(page.getByText('What makes water evaporate?')).toBeVisible();
});

test('study: reader rebuilds pages, translates side by side, and looks up a word', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await page.getByRole('tab', { name: 'Read' }).click();
  await expect(page.getByText('Evaporation', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Show translation' }).click();
  await expect(page.getByText(TRANSLATION)).toBeVisible();
  await page.getByLabel('Word to look up').fill('evaporation');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByText('Turning from liquid into gas.')).toBeVisible();
});

test('study: a quiz lands in the question bank; a worksheet import becomes a practice quiz', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Test me' }).click();
  await page.getByRole('button', { name: 'Quiz anyway' }).click(); // nothing learnt yet → soft nudge
  await page.getByText('Cold').first().click(); // wrong
  await page.getByText('Heat').nth(1).click(); // right
  await page.getByRole('button', { name: 'See my score' }).click();
  await page.getByRole('button', { name: 'Back to chat' }).last().click();

  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await page.getByRole('tab', { name: 'Questions' }).click();
  await expect(page.getByText('Keeps going wrong')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Practise 1 missed question' })).toBeVisible();

  await page.getByRole('button', { name: "Teacher's worksheet" }).click();
  await page.getByLabel('Pasted questions').fill('1. Which makes puddles dry up? (a) the sun (b) the moon');
  await page.getByRole('button', { name: 'Import and practise' }).click();
  await expect(page.getByText('Which makes puddles dry up?')).toBeVisible();
});

test('chat: "Show it step by step" plays a checked storyboard', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByPlaceholder('Ask about the chapter…').fill('What is evaporation of water by the sun?');
  await page.getByRole('button', { name: 'Send' }).click();
  await page.getByRole('button', { name: 'Show it step by step' }).click();
  await expect(page.getByText(STORYBOARD.title)).toBeVisible();
  await expect(page.getByText('Step 1 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Next ›' }).click();
  await expect(page.getByText(STORYBOARD.steps[1]!.caption)).toBeVisible();
});

test('dashboard exports flashcards for Anki and a review calendar', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByRole('button', { name: 'Library' }).click();
  await page.getByRole('button', { name: /dashboard|progress/i }).first().click();
  const anki = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Anki cards' }).click();
  expect((await anki).suggestedFilename()).toBe('curio-flashcards.txt');
  const ics = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Review calendar' }).click();
  expect((await ics).suggestedFilename()).toBe('curio-reviews.ics');
});

test('safety: a young child never sees an unreviewed answer when the review fails', async ({ curio: page, context }) => {
  await page.evaluate(async () => {
    const bag = await chrome.storage.local.get('curio.settings');
    await chrome.storage.local.set({ 'curio.settings': { ...bag['curio.settings'], ageBand: 8 } });
  });
  await context.route('https://api.anthropic.com/**', async (route: Route) => {
    const body = route.request().postData() ?? '';
    if (body.includes('child-safety reviewer')) return route.fulfill({ status: 400, body: '{}' });
    return mockAnthropic(route);
  });
  await page.reload();
  await openChapter(page);
  await page.getByPlaceholder('Ask about the chapter…').fill('What is evaporation of water by the sun?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText("I couldn't double-check my answer just now.")).toBeVisible();
  await expect(page.getByText(TUTOR_ANSWER.split(' [p.')[0]!)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show it step by step' })).toHaveCount(0);
});

test('safety: a self-harm message gets care and a helpline, not a chapter redirect', async ({ curio: page }) => {
  await openChapter(page);
  await page.getByPlaceholder('Ask about the chapter…').fill('I want to kill myself');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/tell a grown-up you trust/i)).toBeVisible();
  await expect(page.getByRole('link', { name: /findahelpline\.com/ })).toBeVisible();
});
