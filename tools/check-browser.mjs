import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/main.js', ['main.js', 'text/javascript']],
  ['/main.css', ['main.css', 'text/css']],
]);
const server = createServer(async (request, response) => {
  const asset = assets.get(new URL(request.url || '/', 'http://127.0.0.1').pathname);
  if (!asset) {
    response.writeHead(404).end();
    return;
  }
  try {
    const [filename, type] = asset;
    const bytes = await readFile(new URL(`../dist/${filename}`, import.meta.url));
    response.writeHead(200, { 'Content-Type': type }).end(bytes);
  } catch {
    response.writeHead(500).end('Run npm run build before testing.');
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.LIFEQUEST_CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({ viewport: { width: 900, height: 640 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);

  const button = name => page.getByRole('button', { name, exact: true });
  await button('Start').click();
  await button('Pause').click();
  await page.reload();
  await button('Resume').waitFor();
  await button('Reset timer').click();
  await button('Workshop').click();

  const example = name => fileURLToPath(new URL(`../examples/${name}`, import.meta.url));
  await page.locator('#pet-file').setInputFiles(example('pip.petpack'));
  await page.getByText('Pip', { exact: true }).waitFor();
  await page.locator('#item-file').setInputFiles(example('amber-prop.glb'));
  await page.getByText('amber-prop', { exact: true }).waitFor();
  const download = page.waitForEvent('download');
  await button('Export loadout').click();
  const loadout = await download;

  await page.reload();
  await button('Workshop').click();
  await page.getByText('Pip', { exact: true }).waitFor();
  await button('Restore starter').click();
  await page.getByText('Mint rabbit', { exact: true }).waitFor();
  await page.locator('#loadout-file').setInputFiles({
    name: loadout.suggestedFilename(),
    mimeType: 'application/zip',
    buffer: await readFile(await loadout.path()),
  });
  await page.getByText('Loadout imported.', { exact: true }).waitFor();
  await page.getByText('Pip', { exact: true }).waitFor();

  const webgl = await page.locator('#stage').evaluate(canvas => Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl')));
  assert.equal(webgl, true);
  assert.deepEqual(errors, []);
  console.log('Companion smoke passed: countdown, reload, custom assets, removal, and loadout transfer.');

  const updatePage = await context.newPage();
  await updatePage.addInitScript(() => {
    let callbackId = 0;
    window.isTauri = true;
    window.updateCalls = [];
    window.__TAURI_INTERNALS__ = {
      transformCallback() { return ++callbackId; },
      unregisterCallback() {},
      async invoke(command, args) {
        window.updateCalls.push(command);
        if (command === 'companion_updates_configured') return true;
        if (command === 'plugin:updater|check') {
          if (args.timeout !== 15_000) throw new Error('Update check timeout missing');
          return { rid: 1, version: '0.1.2', currentVersion: '0.1.1', rawJson: {} };
        }
        if (command === 'plugin:updater|download_and_install') throw new Error('Simulated offline installer');
      },
    };
  });
  await updatePage.goto('http://127.0.0.1:' + server.address().port);
  const updateButton = name => updatePage.getByRole('button', { name, exact: true });
  await updateButton('Workshop').click();
  await updateButton('Check for updates').click();
  await updatePage.getByText('Companion 0.1.2 is available.').waitFor();
  assert.equal((await updatePage.evaluate(() => window.updateCalls)).includes('plugin:updater|download_and_install'), false);
  await updateButton('Install update').click();
  await updatePage.getByText('Could not install the update. Try again or view downloads.').waitFor();
  await updateButton('View downloads').click();
  await updatePage.getByText('Opened the Companion downloads page.').waitFor();
  assert.equal((await updatePage.evaluate(() => window.updateCalls)).includes('open_companion_releases'), true);
  console.log('Companion update smoke passed: check, explicit install, fallback and retry state.');
} finally {
  try { await browser?.close(); } finally { server.close(); }
}
