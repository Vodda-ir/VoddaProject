import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

async function sourceFiles(dir) {
  const entries = await readdir(new URL(`../${dir}/`, import.meta.url), { recursive: true });
  return entries.filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`);
}

test('every <img> in universal-app has an alt attribute', async () => {
  // JSX lives only in .tsx files; .ts files can mention <img> in comments.
  const files = (await sourceFiles('src/universal-app')).filter((f) => f.endsWith('.tsx'));
  let images = 0;
  for (const file of files) {
    const source = await read(file);
    for (const match of source.matchAll(/<img[\s\S]*?>/g)) {
      images += 1;
      assert.match(match[0], /alt=/, `${file} has an <img> without alt: ${match[0].slice(0, 80)}`);
    }
  }
  assert.ok(images > 0, 'expected to find images in universal-app');
});

test('document root declares fa/rtl with language switching support', async () => {
  const layout = await read('src/app/layout.tsx');
  assert.match(layout, /<html lang="fa" dir="rtl"/);
  assert.match(layout, /d\.lang='en'/);
  assert.match(layout, /d\.dir='ltr'/);
});

test('focus-visible styles exist for keyboard navigation', async () => {
  const [styles, globals] = await Promise.all([
    read('src/universal-app/ui/UniversalVisualStyles.tsx'),
    read('src/app/globals.css'),
  ]);
  assert.match(styles + globals, /focus-visible/);
});

test('prefers-reduced-motion is respected', async () => {
  const files = await sourceFiles('src/universal-app');
  let found = false;
  for (const file of files) {
    const source = await read(file);
    if (/prefers-reduced-motion/.test(source)) {
      found = true;
      break;
    }
  }
  assert.ok(found, 'expected at least one prefers-reduced-motion rule in universal-app');
});

test('UI primitives forward aria attributes for accessible labeling', async () => {
  const primitives = await read('src/universal-app/ui/primitives.tsx');
  assert.match(primitives, /aria-label/);
  assert.match(primitives, /aria-/);
});
