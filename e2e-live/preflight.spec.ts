import { chromium, expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockAnthropic } from '../e2e/mock-provider';
import { HINDI_WATER } from './fixtures';

// Key-free preflight: AI mocked, but the REAL embedding models are downloaded
// from Hugging Face and run inside the extension (the mocked suite blocks
// them). Proves the neural + multilingual embedders work under MV3's CSP.
const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

for (const [name, language, file, text] of [
  ['English chapter → bge-small', 'en', 'water.txt', 'The Water Cycle\n\nEvaporation happens when the sun heats water in rivers, lakes and oceans and the water turns into vapour. Condensation happens when water vapour cools high in the sky and forms tiny droplets that make clouds.'],
  ['Hindi chapter → multilingual MiniLM', 'hi', 'jal.txt', HINDI_WATER],
] as const) {
  test(`real embedder loads in the extension: ${name}`, async () => {
    test.setTimeout(15 * 60_000);
    const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'curio-pre-')), {
      channel: 'chromium',
      headless: false,
      args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
    });
    await context.route('https://api.anthropic.com/**', mockAnthropic);
    const hf: string[] = [];
    context.on('requestfinished', (r) => { if (/huggingface|hf\.co/.test(r.url())) hf.push(r.url()); });
    const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const page = await context.newPage();
    const logs: string[] = [];
    page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
    await page.goto(`chrome-extension://${new URL(sw.url()).host}/index.html`);
    await page.evaluate(async (lang) => {
      await chrome.storage.local.set({
        'curio.apiKey': 'sk-ant-test-key',
        'curio.settings': { ageBand: 12, language: lang, provider: 'anthropic', textModel: 'claude-sonnet-5', visionModel: 'claude-sonnet-5', consent: { provider: 'anthropic', acceptedAt: new Date().toISOString() } },
      });
    }, language);
    await page.reload();
    const t0 = Date.now();
    await page.locator('input[type="file"]').first().setInputFiles({ name: file, mimeType: 'text/plain', buffer: Buffer.from(text, 'utf8') });
    await expect(page.getByRole('button', { name: 'Test me' })).toBeVisible({ timeout: 12 * 60_000 });
    const secs = Math.round((Date.now() - t0) / 1000);
    const basic = await page.getByText('basic reading mode').isVisible();
    console.log(JSON.stringify({ name, secs, basicMode: basic, modelFiles: [...new Set(hf.map((u) => u.replace(/\?.*/, '').split('/').slice(3, 6).join('/')))], curioLogs: logs.filter((l) => l.includes('[Curio]')).slice(0, 5) }, null, 1));
    expect(basic, 'fell back to lexical: neural embedder did not run in the extension').toBe(false);
    await context.close();
  });
}
