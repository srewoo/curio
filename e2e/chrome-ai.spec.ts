import { expect, test, uploadFile } from './fixtures';

// Chrome's built-in model (Gemini Nano) isn't in Playwright's Chromium, so a
// fake Prompt API is injected into the extension page. It checks that the
// on-device provider needs no key, runs in the page, and never touches the network.
const LOCAL_ANSWER = 'On-device answer: the sun warms the water and it rises as vapour.';

test('Chrome built-in AI: set up without a key and tutor fully on-device', async ({ context, extensionId }) => {
  await context.addInitScript((answer: string) => {
    // Answers by role, like the cloud mock: the safety reviewer must say SAFE.
    const session = (system: string) => {
      const reply = system.includes('child-safety reviewer') ? 'SAFE' : answer;
      return {
        prompt: async () => reply,
        promptStreaming: () => new ReadableStream<string>({ start(c) { c.enqueue(reply); c.close(); } }),
        destroy: () => undefined,
      };
    };
    (globalThis as { LanguageModel?: unknown }).LanguageModel = {
      availability: async () => 'available',
      create: async (o?: { initialPrompts?: { content: unknown }[] }) => session(String(o?.initialPrompts?.[0]?.content ?? '')),
      params: async () => ({ defaultTopK: 3, maxTopK: 8, defaultTemperature: 1, maxTemperature: 2 }),
    };
  }, LOCAL_ANSWER);

  const cloudCalls: string[] = [];
  context.on('request', (r) => {
    if (/anthropic|openai|googleapis|openrouter/.test(r.url())) cloudCalls.push(r.url());
  });

  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/index.html`);
  await expect(page.getByText('Welcome to Curio')).toBeVisible();
  await page.locator('select').first().selectOption('chrome');
  await expect(page.getByText(/✓ Ready\. Runs on this computer/)).toBeVisible();
  await expect(page.getByPlaceholder('sk-…')).toHaveCount(0); // no key field
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start learning' }).click();

  await uploadFile(page, 'water.txt', 'text/plain', Buffer.from('Evaporation happens when the sun heats water and it turns into vapour.\n\nClouds form from droplets.'));
  await page.getByPlaceholder('Ask about the chapter…').fill('What is evaporation of water by the sun?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(LOCAL_ANSWER)).toBeVisible();
  expect(cloudCalls).toEqual([]);
});
