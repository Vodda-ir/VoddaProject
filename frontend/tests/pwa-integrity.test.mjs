import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('manifest.webmanifest exists and is a valid installable PWA manifest', async () => {
  const manifest = JSON.parse(await read('public/manifest.webmanifest'));
  assert.ok(manifest.name && manifest.short_name, 'name/short_name required');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.dir, 'rtl');
  assert.equal(manifest.lang, 'fa');
  assert.ok(manifest.start_url, 'start_url required');
  const sizes = manifest.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), '192 and 512 icons required');
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'), 'maskable icon required');
});

test('manifest icons referenced by the manifest exist on disk', async () => {
  const manifest = JSON.parse(await read('public/manifest.webmanifest'));
  for (const icon of manifest.icons) {
    await read(`public${icon.src}`);
  }
});

test('layout references the manifest and registers the service worker', async () => {
  const layout = await read('src/app/layout.tsx');
  assert.match(layout, /manifest:\s*'\/manifest\.webmanifest'/);
  assert.match(layout, /serviceWorker\.register\('\/sw\.js'\)/);
});

test('service worker never caches API or auth traffic', async () => {
  const sw = await read('public/sw.js');
  assert.match(sw, /\/api\//, 'expected an /api/ guard');
  const apiGuard = sw.indexOf("/api/");
  const respondWith = sw.indexOf('event.respondWith');
  assert.ok(apiGuard !== -1 && respondWith !== -1 && apiGuard < respondWith, '/api/ guard must precede respondWith');
  assert.match(sw, /request\.method !== 'GET'/, 'only GET requests may be cached');
});

test('theme_color in manifest matches the layout viewport themeColor', async () => {
  const manifest = JSON.parse(await read('public/manifest.webmanifest'));
  const layout = await read('src/app/layout.tsx');
  const match = layout.match(/themeColor:\s*'(#[0-9a-fA-F]{6})'/);
  assert.ok(match, 'themeColor not found in layout');
  assert.equal(manifest.theme_color, match[1]);
});
